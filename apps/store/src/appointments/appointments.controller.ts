import { BadRequestException, Controller } from '@nestjs/common';
import { MessagePattern, Payload, RpcException } from '@nestjs/microservices';
import { AppointmentCommands } from '@optimistic-tanuki/constants';
import {
  CreateAppointmentDto,
  UpdateAppointmentDto,
  ApproveAppointmentDto,
  DenyAppointmentDto,
} from '@optimistic-tanuki/models';
import { AppointmentsService } from './appointments.service';

@Controller()
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @MessagePattern({ cmd: 'createAppointment' })
  async create(@Payload() createAppointmentDto: CreateAppointmentDto) {
    try {
      return await this.appointmentsService.create(createAppointmentDto);
    } catch (error) {
      if (error instanceof BadRequestException)
        throw new RpcException(error.getResponse());
      throw error;
    }
  }

  @MessagePattern(AppointmentCommands.COUNT_PENDING_APPOINTMENTS)
  countPending() {
    return this.appointmentsService.countPending();
  }

  @MessagePattern({ cmd: 'findAllAppointments' })
  findAll(@Payload() payload?: { ownerId?: string | null }) {
    return this.appointmentsService.findAll(payload?.ownerId ?? null);
  }

  @MessagePattern({ cmd: 'findUserAppointments' })
  findUserAppointments(
    @Payload() payload: { userId: string; ownerId?: string | null }
  ) {
    return this.appointmentsService.findUserAppointments(
      payload.userId,
      payload.ownerId ?? null
    );
  }

  @MessagePattern({ cmd: 'findUserInvoices' })
  findUserInvoices(
    @Payload() payload: { userId: string; ownerId?: string | null }
  ) {
    return this.appointmentsService.findUserInvoices(
      payload.userId,
      payload.ownerId ?? null
    );
  }

  @MessagePattern({ cmd: 'findOneAppointment' })
  findOne(@Payload() id: string) {
    return this.appointmentsService.findOne(id);
  }

  @MessagePattern({ cmd: 'updateAppointment' })
  update(
    @Payload() data: { id: string; updateAppointmentDto: UpdateAppointmentDto }
  ) {
    return this.appointmentsService.update(data.id, data.updateAppointmentDto);
  }

  @MessagePattern({ cmd: 'approveAppointment' })
  approve(
    @Payload()
    data: {
      id: string;
      approveAppointmentDto: ApproveAppointmentDto;
      requesterOwnerId?: string;
    }
  ) {
    return this.appointmentsService.approve(
      data.id,
      data.approveAppointmentDto,
      data.requesterOwnerId
    );
  }

  @MessagePattern({ cmd: 'denyAppointment' })
  deny(
    @Payload() data: { id: string; denyAppointmentDto: DenyAppointmentDto }
  ) {
    return this.appointmentsService.deny(data.id, data.denyAppointmentDto);
  }

  @MessagePattern({ cmd: 'cancelAppointment' })
  cancel(@Payload() id: string) {
    return this.appointmentsService.cancel(id);
  }

  @MessagePattern({ cmd: 'completeAppointment' })
  complete(
    @Payload() payload: string | { id: string; requesterOwnerId?: string }
  ) {
    const { id, requesterOwnerId } =
      typeof payload === 'string'
        ? { id: payload, requesterOwnerId: undefined }
        : payload;
    return this.appointmentsService.complete(id, requesterOwnerId);
  }

  @MessagePattern({ cmd: 'generateInvoice' })
  generateInvoice(
    @Payload() payload: string | { id: string; requesterOwnerId?: string }
  ) {
    const { id, requesterOwnerId } =
      typeof payload === 'string'
        ? { id: payload, requesterOwnerId: undefined }
        : payload;
    return this.appointmentsService.generateInvoice(id, requesterOwnerId);
  }

  @MessagePattern({ cmd: 'payInvoice' })
  payInvoice(@Payload() data: { id: string; userId: string }) {
    return this.appointmentsService.payInvoice(data.id, data.userId);
  }
}
