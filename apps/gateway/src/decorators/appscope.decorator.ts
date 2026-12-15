import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';

export const AppScope = createParamDecorator(
  (data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    return request.headers['x-ot-appscope'] || null;
  }
);

export const OPERATOR_REVIEW_KEY = 'operator-review-scope';
export const OperatorReview = () => SetMetadata(OPERATOR_REVIEW_KEY, true);
// Only the permission guard chooses a target. Never treat a query value as a grant.
export const ReviewScope = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    return request.reviewScope ?? request.headers['x-ot-appscope'];
  }
);
