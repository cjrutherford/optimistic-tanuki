import { Controller, Logger } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  StoreCheckoutCommand,
  type CheckoutRequest,
} from '@optimistic-tanuki/store-contracts';
import { CheckoutService } from './checkout.service';
import { CheckoutError } from './stripe-test';
@Controller()
export class CheckoutController {
  constructor(private service: CheckoutService) {}
  @MessagePattern(StoreCheckoutCommand)
  async checkout(@Payload() request: CheckoutRequest) {
    try {
      return await this.service.execute(request);
    } catch (error) {
      if (error instanceof CheckoutError) return { error: error.message };
      Logger.error('Store checkout failed during ' + request.action);
      return {
        error: 'Checkout could not be confirmed. Retry the same request.',
      };
    }
  }
}
