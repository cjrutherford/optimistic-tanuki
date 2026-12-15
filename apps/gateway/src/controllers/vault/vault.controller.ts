import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  Inject,
  Logger,
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
  HttpStatus,
  HttpCode,
  Header,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { Response } from 'express';
import { firstValueFrom } from 'rxjs';
import * as crypto from 'crypto';
import {
  VAULT_VERIFY_ESCROW_OTP,
  VAULT_REGISTER_ESCROW,
  VAULT_READ_ORIGINAL,
  VAULT_VERIFY_TWILIO_PROVIDER,
  VAULT_GET_WISP_AUDIT,
  VAULT_APPEND_AUDIT_EVENT,
  VAULT_EXPORT_WISP_AUDIT,
  VAULT_INGEST_DOCUMENT,
  COPILOT_QUERY_DOCUMENTS,
  ServiceTokens,
} from '@optimistic-tanuki/constants';
import {
  UploadDocumentDto,
  DocumentAuditResponseDto,
  WireVerificationRequestDto,
  WireInstructionResponseDto,
  CopilotQueryDto,
  CopilotResponseDto,
  RegisterEscrowInput,
  EscrowEnrollmentResult,
  TwilioProviderStatus,
  VaultTokenIssueInput,
  VaultTokenPurpose,
  WispAuditLogDto,
  ComplianceAuditExport,
  ComplianceAuditExportFormat,
  ComplianceAuditLogRecord,
} from '@optimistic-tanuki/models';
import {
  TimeLockedOtpService,
  AntivirusScanInterceptor,
} from '@optimistic-tanuki/business-security';

import { AuthGuard } from '../../auth/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../decorators/permissions.decorator';
import { TenantContextGuard } from '../../guards/tenant-context.guard';
import { UserDetails } from '../../decorators/user.decorator';
import {
  VAULT_STAFF_PERMISSION,
  VaultTenantResolver,
} from '../../security/vault-tenant-resolver.service';
import {
  VAULT_TOKEN_PURPOSES,
  VaultTokenService,
} from '../../security/vault-token.service';
import { extractVaultText } from './vault-text-extractor';

type VaultRequest = {
  user?: Pick<UserDetails, 'userId' | 'profileId'>;
  tenantId?: string;
  tenant?: { tenantId?: string };
  headers?: Record<string, string | string[] | undefined>;
};

/**
 * The caller's own bearer token, taken from the request rather than from the
 * body.
 *
 * The copilot acts on an MCP session opened with this, and the tenant that
 * decides which documents it may read is derived from that session. Forwarding
 * the header is what makes the vault's tenant binding real rather than a field
 * the caller gets to fill in.
 */
const bearerToken = (req: VaultRequest | undefined): string | undefined => {
  const header =
    req?.headers?.['authorization'] ?? req?.headers?.['Authorization'];
  const value = Array.isArray(header) ? header[0] : header;
  const match = /^Bearer\s+(.+)$/i.exec(value?.trim() ?? '');
  return match?.[1]?.trim() || undefined;
};

@ApiTags('vault')
@ApiBearerAuth()
@Controller(['v1/vault', 'vault'])
export class VaultController {
  private readonly logger = new Logger(VaultController.name);

  constructor(
    @Inject(ServiceTokens.FINANCE_SERVICE)
    private readonly financeClient: ClientProxy,
    @Inject(ServiceTokens.AI_ORCHESTRATION_SERVICE)
    private readonly aiClient: ClientProxy,
    @Inject(ServiceTokens.COMPLIANCE_AUDIT_SERVICE)
    private readonly complianceAuditClient: ClientProxy,
    private readonly otpService: TimeLockedOtpService,
    private readonly vaultTokenService: VaultTokenService,
    private readonly vaultTenantResolver: VaultTenantResolver
  ) {}

  @UseGuards(TenantContextGuard, AuthGuard)
  @Post('drop/:token')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(AntivirusScanInterceptor)
  @ApiOperation({
    summary:
      'Upload confidential client document to Practice Vault with ClamAV scan and chained SHA-256 audit log',
  })
  @ApiResponse({
    status: 200,
    description: 'Document audited and sealed',
    type: DocumentAuditResponseDto,
  })
  async dropDocument(
    @Param('token') token: string,
    @Body() dto: UploadDocumentDto,
    @Req()
    req: VaultRequest & {
      file?: { originalname?: string; buffer?: Buffer };
      antivirusStatus?: string;
      ip?: string;
    }
  ): Promise<DocumentAuditResponseDto> {
    const effectiveToken = (token || dto.token)?.trim();
    if (!effectiveToken) {
      throw new BadRequestException('A vault drop token is required.');
    }

    const claims = await this.vaultTokenService.validate(
      effectiveToken,
      VAULT_TOKEN_PURPOSES.DOCUMENT_DROP
    );
    const requestTenantId = req?.tenantId || req?.tenant?.tenantId;
    if (
      !claims.recipientUserId ||
      claims.recipientUserId !== req?.user?.userId ||
      requestTenantId !== claims.tenantId
    ) {
      throw new ForbiddenException(
        'Vault token does not match the resolved tenant context or signed-in recipient.'
      );
    }

    const tenantId = claims.tenantId;
    const fileName = (dto.fileName || req?.file?.originalname)?.trim();
    if (!fileName) {
      throw new BadRequestException('A document file name is required.');
    }

    let fileBuffer: Buffer | undefined;
    if (dto.fileBase64) {
      fileBuffer = Buffer.from(dto.fileBase64, 'base64');
    } else if (req?.file?.buffer) {
      fileBuffer = req.file.buffer;
    }

    if (!fileBuffer || fileBuffer.length === 0) {
      throw new BadRequestException('A document file is required.');
    }

    const documentHash = crypto
      .createHash('sha256')
      .update(fileBuffer)
      .digest('hex');
    const antivirusStatus = req?.antivirusStatus;
    if (antivirusStatus !== 'clean') {
      throw new ServiceUnavailableException(
        'A verified clean antivirus scan result is required.'
      );
    }

    const consumedClaims = await this.vaultTokenService.consume(
      effectiveToken,
      VAULT_TOKEN_PURPOSES.DOCUMENT_DROP
    );
    const extraction = await extractVaultText(fileBuffer, fileName);
    const stored = await firstValueFrom(
      this.complianceAuditClient.send<{ documentId: string }>(
        VAULT_INGEST_DOCUMENT,
        {
          tenantId,
          documentId: consumedClaims.documentId,
          fileName,
          mimeType: dto.mimeType,
          documentHash,
          contentText: extraction.text,
          fileBase64: fileBuffer.toString('base64'),
        }
      )
    );
    if (stored?.documentId !== consumedClaims.documentId)
      throw new ServiceUnavailableException(
        'Document storage was not confirmed.'
      );
    const auditRecord = await firstValueFrom(
      this.complianceAuditClient.send<ComplianceAuditLogRecord>(
        VAULT_APPEND_AUDIT_EVENT,
        {
          tenantId,
          action: 'PRACTICE_VAULT_DOCUMENT_UPLOAD',
          documentId: consumedClaims.documentId,
          fileName,
          documentHash,
          antivirusStatus,
          complianceStandard: 'Document intake record',
          metadata: {
            actor: req.user?.userId,
            tokenId: consumedClaims.jti,
            fileSizeBytes: fileBuffer.length,
            retentionPolicy: 'preserve-original',
            ip: req?.ip,
          },
        }
      )
    );

    this.logger.log(
      `Audited upload for document ${
        consumedClaims.documentId
      }. Chained hash: ${auditRecord.chainedHash.substring(0, 12)}...`
    );

    return {
      id: auditRecord.id,
      tenantId: auditRecord.tenantId,
      documentId: auditRecord.documentId,
      fileName: auditRecord.fileName,
      documentHash: auditRecord.documentHash,
      previousHash: auditRecord.previousHash,
      chainedHash: auditRecord.chainedHash,
      antivirusStatus,
      complianceStandard: auditRecord.complianceStandard,
      wispCompliant: false,
      timestamp: auditRecord.timestamp,
      scannedAt: auditRecord.timestamp,
    };
  }

  /** Body-token variant, kept separate so OpenAPI does not declare a token
   * path parameter on `/drop`. */
  @UseGuards(TenantContextGuard, AuthGuard)
  @Post('drop')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(AntivirusScanInterceptor)
  @ApiOperation({
    summary:
      'Upload confidential client document to Practice Vault with ClamAV scan and chained SHA-256 audit log',
  })
  @ApiResponse({
    status: 200,
    description: 'Document audited and sealed',
    type: DocumentAuditResponseDto,
  })
  async dropDocumentWithBodyToken(
    @Body() dto: UploadDocumentDto,
    @Req()
    req: VaultRequest & {
      file?: { originalname?: string; buffer?: Buffer };
      antivirusStatus?: string;
      ip?: string;
    }
  ): Promise<DocumentAuditResponseDto> {
    return this.dropDocument('', dto, req);
  }

  @UseGuards(TenantContextGuard, AuthGuard)
  @Post('escrow-verify/:token')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify 6-digit rolling TOTP and decrypt escrow wire instructions',
  })
  @ApiResponse({
    status: 200,
    description: 'Decrypted wire instructions',
    type: WireInstructionResponseDto,
  })
  async verifyEscrowOtp(
    @Param('token') token: string,
    @Body() dto: WireVerificationRequestDto,
    @Req() req: VaultRequest
  ): Promise<WireInstructionResponseDto> {
    const effectiveToken = (token || dto.token)?.trim();
    if (!effectiveToken) {
      throw new BadRequestException(
        'An escrow verification token is required.'
      );
    }

    const claims = await this.vaultTokenService.validate(
      effectiveToken,
      VAULT_TOKEN_PURPOSES.ESCROW_WIRE
    );
    const requestTenantId = req?.tenantId || req?.tenant?.tenantId;
    if (
      !claims.recipientUserId ||
      claims.recipientUserId !== req?.user?.userId ||
      requestTenantId !== claims.tenantId
    ) {
      throw new ForbiddenException(
        'Vault token does not match the resolved tenant context or signed-in recipient.'
      );
    }

    const otpCode = dto.otpCode?.trim();
    if (!otpCode || !/^\d{6}$/.test(otpCode)) {
      throw new UnauthorizedException(
        'A valid six-digit rolling TOTP is required for escrow access.'
      );
    }

    const verificationPayload: WireVerificationRequestDto = {
      token: claims.documentId,
      otpCode,
      tenantId: claims.tenantId,
    };

    this.logger.log(`Verifying rolling TOTP for document ${claims.documentId}`);
    const wire = await firstValueFrom(
      this.financeClient.send<WireInstructionResponseDto>(
        VAULT_VERIFY_ESCROW_OTP,
        verificationPayload
      )
    );
    if (!wire) {
      throw new ServiceUnavailableException(
        'Escrow verification did not return wire instructions.'
      );
    }

    await this.vaultTokenService.consume(
      effectiveToken,
      VAULT_TOKEN_PURPOSES.ESCROW_WIRE
    );
    return wire;
  }

  /** Body-token variant, kept separate so OpenAPI does not declare a token
   * path parameter on `/escrow-verify`. */
  @UseGuards(TenantContextGuard, AuthGuard)
  @Post('escrow-verify')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify 6-digit rolling TOTP and decrypt escrow wire instructions',
  })
  @ApiResponse({
    status: 200,
    description: 'Decrypted wire instructions',
    type: WireInstructionResponseDto,
  })
  async verifyEscrowOtpWithBodyToken(
    @Body() dto: WireVerificationRequestDto,
    @Req() req: VaultRequest
  ): Promise<WireInstructionResponseDto> {
    return this.verifyEscrowOtp('', dto, req);
  }

  @UseGuards(AuthGuard, PermissionsGuard)
  @RequirePermissions(VAULT_STAFF_PERMISSION)
  @Post('escrow/register')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Register an escrow wire record and return the authenticator enrollment exactly once',
  })
  async registerEscrow(
    @Req() req: VaultRequest,
    @Body() dto: RegisterEscrowInput
  ): Promise<EscrowEnrollmentResult> {
    const tenantId = await this.vaultTenantResolver.resolve(req?.user);
    this.logger.log(`Registering escrow wire record for tenant ${tenantId}.`);
    const enrolled = await firstValueFrom(
      this.financeClient.send<EscrowEnrollmentResult>(VAULT_REGISTER_ESCROW, {
        token: dto.token,
        beneficiary: dto.beneficiary,
        bankName: dto.bankName,
        routingNumber: dto.routingNumber,
        accountNumber: dto.accountNumber,
        reference: dto.reference,
        tenantId,
      })
    );
    if (!enrolled || typeof enrolled.enrollmentUri !== 'string') {
      throw new ServiceUnavailableException(
        'Escrow registration did not return an enrollment.'
      );
    }
    return enrolled;
  }

  @Post('escrow-verify/:token/sms')
  @Header('Cache-Control', 'private, no-store')
  async requestEscrowSmsOtp(
    @Param('token') _token: string,
    @Body() _dto: unknown
  ): Promise<never> {
    throw new ForbiddenException(
      'Use the enrolled authenticator. SMS delivery is disabled.'
    );
  }

  @UseGuards(AuthGuard, PermissionsGuard)
  @RequirePermissions(VAULT_STAFF_PERMISSION)
  @Get('documents/:id/original')
  async downloadOriginal(
    @Param('id') id: string,
    @Req() req: VaultRequest,
    @Res() response: Response
  ) {
    const { bytes, file } = await this.recordDocumentAccess(
      id,
      req,
      'PRACTICE_VAULT_DOCUMENT_DOWNLOAD'
    );
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Type', 'application/octet-stream');
    response.setHeader(
      'Content-Disposition',
      'attachment; filename="' +
        file.fileName.replace(/[^a-zA-Z0-9._-]/g, '_') +
        '"'
    );
    response.send(bytes);
  }

  // Every archive is already insert-only. This records a staff preservation
  // instruction against the authenticated original, without exposing its bytes.
  @UseGuards(AuthGuard, PermissionsGuard)
  @RequirePermissions(VAULT_STAFF_PERMISSION)
  @Post('documents/:id/holds')
  @Header('Cache-Control', 'private, no-store')
  async recordHold(@Param('id') id: string, @Req() req: VaultRequest) {
    const { event } = await this.recordDocumentAccess(
      id,
      req,
      'PRACTICE_VAULT_HOLD_RECORDED'
    );
    return { documentId: id, recordId: event.id };
  }

  private async recordDocumentAccess(
    id: string,
    req: VaultRequest,
    action: 'PRACTICE_VAULT_HOLD_RECORDED' | 'PRACTICE_VAULT_DOCUMENT_DOWNLOAD'
  ) {
    const tenantId = await this.vaultTenantResolver.resolve(req.user);
    const file = await firstValueFrom(
      this.complianceAuditClient.send<{
        tenantId: string;
        documentId: string;
        fileBase64: string;
        fileName: string;
        documentHash: string;
      }>(VAULT_READ_ORIGINAL, { tenantId, documentId: id })
    );
    if (!file || file.tenantId !== tenantId || file.documentId !== id)
      throw new ForbiddenException('Document unavailable.');
    const bytes = Buffer.from(file.fileBase64, 'base64');
    if (
      !bytes.length ||
      crypto.createHash('sha256').update(bytes).digest('hex') !==
        file.documentHash
    )
      throw new ServiceUnavailableException('Document check failed.');
    const event = await firstValueFrom(
      this.complianceAuditClient.send<ComplianceAuditLogRecord>(
        VAULT_APPEND_AUDIT_EVENT,
        {
          tenantId,
          documentId: id,
          action,
          fileName: file.fileName,
          documentHash: file.documentHash,
          metadata: { actor: req.user?.userId },
        }
      )
    );
    if (
      !event?.id ||
      event.tenantId !== tenantId ||
      event.documentId !== id ||
      event.action !== action ||
      event.documentHash !== file.documentHash
    )
      throw new ServiceUnavailableException(
        'Document audit was not confirmed.'
      );
    return { file, bytes, event };
  }

  @UseGuards(AuthGuard, PermissionsGuard)
  @RequirePermissions(VAULT_STAFF_PERMISSION)
  @Get('notifications/twilio-status')
  @ApiOperation({
    summary: 'Verify the Twilio provider credentials without sending an SMS',
  })
  async twilioStatus(@Req() req: VaultRequest): Promise<TwilioProviderStatus> {
    await this.vaultTenantResolver.resolve(req?.user);
    return firstValueFrom(
      this.financeClient.send<TwilioProviderStatus>(
        VAULT_VERIFY_TWILIO_PROVIDER,
        {}
      )
    );
  }

  @UseGuards(AuthGuard, PermissionsGuard)
  @RequirePermissions(VAULT_STAFF_PERMISSION)
  @Get('compliance/wisp')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary:
      'Retrieve the staff audit ledger with chained SHA-256 verification',
  })
  @ApiResponse({
    status: 200,
    description: 'Cryptographically verified WISP audit log',
    type: WispAuditLogDto,
  })
  async getWispComplianceAudit(
    @Req() req: VaultRequest,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ): Promise<WispAuditLogDto> {
    const tenantId = await this.vaultTenantResolver.resolve(req?.user);
    this.logger.log(`Retrieving WISP compliance logs for tenant ${tenantId}`);
    return firstValueFrom(
      this.complianceAuditClient.send<WispAuditLogDto>(VAULT_GET_WISP_AUDIT, {
        tenantId,
        page: page ? parseInt(page, 10) : undefined,
        limit: limit ? parseInt(limit, 10) : undefined,
      })
    );
  }

  @UseGuards(AuthGuard, PermissionsGuard)
  @RequirePermissions(VAULT_STAFF_PERMISSION)
  @Get('compliance/wisp/export')
  @ApiOperation({
    summary:
      'Export the tenant WISP compliance audit chain for regulatory review',
  })
  @ApiResponse({
    status: 200,
    description: 'WISP audit chain export with integrity evidence',
  })
  async exportWispComplianceAudit(
    @Req() req: VaultRequest,
    @Query('format') format: string | undefined,
    @Res() response: Response
  ): Promise<void> {
    const exportFormat = this.normalizeExportFormat(format);
    const tenantId = await this.vaultTenantResolver.resolve(req?.user);
    this.logger.log(
      `Retrieving ${exportFormat} WISP compliance export for tenant ${tenantId}`
    );
    const exported = await firstValueFrom(
      this.complianceAuditClient.send<ComplianceAuditExport>(
        VAULT_EXPORT_WISP_AUDIT,
        {
          tenantId,
          format: exportFormat,
        }
      )
    );
    if (
      !exported ||
      typeof exported.content !== 'string' ||
      !Array.isArray(exported.records)
    ) {
      throw new ServiceUnavailableException(
        'The WISP compliance export is unavailable.'
      );
    }
    if (
      exported.tenantId !== tenantId ||
      (Array.isArray(exported.records) &&
        exported.records.some(
          (record) => !record || record.tenantId !== tenantId
        ))
    ) {
      throw new ForbiddenException(
        'The export tenant did not match the authenticated tenant.'
      );
    }

    const body = Buffer.from(exported.content, 'utf8');
    response.setHeader(
      'Content-Type',
      exportFormat === 'csv'
        ? 'text/csv; charset=utf-8'
        : 'application/json; charset=utf-8'
    );
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="${this.safeExportFilename(
        exported.filename,
        exportFormat
      )}"`
    );
    response.setHeader('Content-Length', body.byteLength);
    response.setHeader('Cache-Control', 'no-store');
    response.send(body);
  }

  @UseGuards(AuthGuard, PermissionsGuard)
  @RequirePermissions(VAULT_STAFF_PERMISSION)
  @Post('copilot/query')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Confidential air-gapped indexing and transcript query via on-premises Ollama / MCP',
  })
  @ApiResponse({
    status: 200,
    description: 'Air-gapped response with citations',
    type: CopilotResponseDto,
  })
  async copilotQuery(
    @Req() req: VaultRequest,
    @Body() dto: CopilotQueryDto
  ): Promise<CopilotResponseDto> {
    const tenantId = await this.vaultTenantResolver.resolve(req?.user);
    this.logger.log(
      `Dispatching a confidential document query for tenant ${tenantId}`
    );
    return firstValueFrom(
      this.aiClient.send<CopilotResponseDto>(COPILOT_QUERY_DOCUMENTS, {
        ...dto,
        tenantId,
        // Set after the spread, so a client that put its own credential in the
        // body has it replaced by the one it actually authenticated with.
        accessToken: bearerToken(req),
      })
    );
  }

  @UseGuards(AuthGuard, PermissionsGuard)
  @RequirePermissions(VAULT_STAFF_PERMISSION)
  @Post('tokens/issue')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Issue a single-use vault magic-link token for a tenant document',
  })
  async issueVaultToken(
    @Req() req: VaultRequest,
    @Body() dto: VaultTokenIssueInput & { purpose: VaultTokenPurpose }
  ): Promise<{ token: string }> {
    const tenantId = await this.vaultTenantResolver.resolve(req?.user);
    const purpose = dto?.purpose;
    if (
      purpose !== VAULT_TOKEN_PURPOSES.DOCUMENT_DROP &&
      purpose !== VAULT_TOKEN_PURPOSES.ESCROW_WIRE
    ) {
      throw new BadRequestException('A valid vault token purpose is required.');
    }
    const documentId = dto?.documentId?.trim();
    if (!documentId) {
      throw new BadRequestException('A vault document id is required.');
    }
    const recipientUserId =
      typeof dto.recipientUserId === 'string' ? dto.recipientUserId.trim() : '';
    if (!recipientUserId || recipientUserId.length > 128)
      throw new BadRequestException('A recipient account is required.');
    const token = await this.vaultTokenService.issue({
      recipientUserId,
      tenantId,
      documentId,
      purpose,
      expiresInSeconds: dto?.expiresInSeconds,
      issuedBy: req?.user?.userId,
    });
    this.logger.log(`Issued ${purpose} vault token for tenant ${tenantId}.`);
    return { token };
  }

  @UseGuards(AuthGuard, PermissionsGuard)
  @RequirePermissions(VAULT_STAFF_PERMISSION)
  @Post('tokens/revoke')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Revoke a vault magic-link token before it is consumed',
  })
  async revokeVaultToken(
    @Body() dto: { token?: string },
    @Req() req?: VaultRequest
  ): Promise<{ revoked: true }> {
    const rawToken = dto?.token?.trim();
    if (!rawToken) {
      throw new BadRequestException('A vault token is required.');
    }
    await this.vaultTokenService.revoke(
      rawToken,
      await this.vaultTenantResolver.resolve(req?.user)
    );
    return { revoked: true };
  }

  private normalizeExportFormat(
    format: string | undefined
  ): ComplianceAuditExportFormat {
    if (format === undefined || format === '') {
      return 'csv';
    }
    if (format !== 'csv' && format !== 'json') {
      throw new BadRequestException('format must be csv or json');
    }
    return format;
  }

  private safeExportFilename(
    filename: unknown,
    format: ComplianceAuditExportFormat
  ): string {
    const fallback = `wisp-compliance-audit-export.${format}`;
    if (typeof filename !== 'string') {
      return fallback;
    }
    const safe = filename
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/^\.+/, '')
      .replace(/\.[^.]*$/, '');
    return `${safe || 'wisp-compliance-audit-export'}.${format}`;
  }
}
