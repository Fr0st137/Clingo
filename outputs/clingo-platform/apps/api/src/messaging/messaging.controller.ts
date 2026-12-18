import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Put, Query } from "@nestjs/common";
import { MessagingService } from "./messaging.service";

@Controller("messaging")
export class MessagingController {
  constructor(private readonly chat: MessagingService) {}

  @Post("orders/:order/visits/:visit")
  open(@Headers("authorization") auth: string, @Param("order", ParseUUIDPipe) order: string, @Param("visit") visit: string) {
    return this.chat.open(auth, order, visit);
  }

  @Post("clients/:id")
  openClient(@Headers("authorization") auth: string, @Param("id", ParseUUIDPipe) id: string) {
    return this.chat.openClient(auth,id);
  }

  @Post("contacts/:panel")
  sync(@Headers("authorization") auth: string, @Param("panel") panel: string) {
    return this.chat.syncContacts(auth,panel);
  }

  @Get("threads")
  list(@Headers("authorization") auth: string, @Query("offset") offset?: string, @Query("panel") panel?: string) {
    return this.chat.list(auth, offset, panel);
  }

  @Post("threads/:id/ticket")
  ticket(@Headers("authorization") auth: string, @Param("id", ParseUUIDPipe) id: string) {
    return this.chat.ticket(auth,id);
  }

  @Get("threads/:id/messages")
  history(@Headers("authorization") auth: string, @Param("id", ParseUUIDPipe) id: string, @Query("after") after?: string, @Query("before") before?: string) {
    return this.chat.history(auth, id, after, before);
  }

  @Post("threads/:id/messages")
  send(@Headers("authorization") auth: string, @Param("id", ParseUUIDPipe) id: string, @Body() value: unknown) {
    return this.chat.send(auth, id, value);
  }

  @Put("threads/:id/read")
  read(@Headers("authorization") auth: string, @Param("id", ParseUUIDPipe) id: string, @Body() value: unknown) {
    return this.chat.read(auth, id, value);
  }
}
