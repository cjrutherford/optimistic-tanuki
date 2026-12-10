import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  ReminderCompletion,
  ReminderInput,
  TaskReminderService,
} from './task-reminder.service';

@Controller()
export class TaskReminderController {
  constructor(private readonly service: TaskReminderService) {}
  @MessagePattern({ cmd: 'taskReminder.get' }) get(
    @Payload() payload: ReminderInput
  ) {
    return this.service.get(payload);
  }
  @MessagePattern({ cmd: 'taskReminder.schedule' }) schedule(
    @Payload() payload: ReminderInput
  ) {
    return this.service.schedule(payload);
  }
  @MessagePattern({ cmd: 'taskReminder.cancel' }) cancel(
    @Payload() payload: ReminderInput
  ) {
    return this.service.cancel(payload);
  }
  @MessagePattern({ cmd: 'taskReminder.claim' }) claim() {
    return this.service.claim();
  }
  @MessagePattern({ cmd: 'taskReminder.finish' }) finish(
    @Payload() payload: ReminderCompletion
  ) {
    return this.service.finish(payload);
  }
}
