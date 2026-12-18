import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { MessagingController } from "./messaging.controller";
import { MessagingService } from "./messaging.service";
import { MessageSockets } from "./message-sockets";

@Module({
  imports: [AuthModule],
  controllers: [MessagingController],
  providers: [MessagingService, MessageSockets]
})
export class MessagingModule {}
