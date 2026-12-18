import { ContactChat1796083200001 } from "./migrations/1796083200001-contact-chat";
import { MessageThreads1796083200000 } from "./migrations/1796083200000-message-threads";
import { EmailVerificationEntity } from "../auth/email-verification.entity";
import { BookingPhotoEntity } from "../dashboard/booking-photo.entity";
import { ProviderJobEntity } from "../provider/provider-jobs.entity";
import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { UserEntity } from "../auth/user.entity";
import { AuthSessionEntity } from "../auth/auth-session.entity";
import { AuthRateLimitEntity } from "../auth/auth-rate-limit.entity";
import { CustomerFavoriteEntity } from "../dashboard/customer-favorite.entity";
import { CustomerReviewEntity, CustomerReviewImageEntity } from "../dashboard/customer-review.entity";
import { BoardFilterEntity } from "../dashboard/board-filter.entity";
import { BoardListingEntity } from "../dashboard/board-listing.entity";
import { BoardSearchFieldEntity } from "../dashboard/board-search-field.entity";
import { ChatContactEntity } from "../dashboard/chat-contact.entity";
import { ChatMessageEntity } from "../dashboard/chat-message.entity";
import { ExternalConnectionEntity } from "../dashboard/external-connection.entity";
import { FavoriteProviderEntity } from "../dashboard/favorite-provider.entity";
import { NotificationSettingEntity } from "../dashboard/notification-setting.entity";
import { OrderEntity } from "../dashboard/order.entity";
import { PanelReviewEntity } from "../dashboard/panel-review.entity";
import { ProviderProfileEntity } from "../dashboard/provider-profile.entity";
import { SettingsSectionEntity } from "../dashboard/settings-section.entity";
import { ProviderAccountEntity, ProviderEmployeeEntity, ProviderMembershipEntity } from "../provider/provider.entity";
import { ProviderClientEntity } from "../provider/provider-clients.entity";
import { ProviderOfferEntity } from "../provider/provider-offers.entity";
import { ProviderReviewEntity } from "../provider/provider-reviews.entity";
import { ProviderMultiOrderEntity } from "../provider/provider-multi-orders.entity";
import { ProviderProjectPhotoEntity } from "../provider/provider-project-photo.entity";

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: "postgres",
        host: config.get<string>("POSTGRES_HOST", "localhost"),
        port: config.get<number>("POSTGRES_PORT", 5432),
        username: config.get<string>("POSTGRES_USER", "clingo"),
        password: config.get<string>("POSTGRES_PASSWORD", "clingo"),
        database: config.get<string>("POSTGRES_DB", "clingo"),
        entities: [
          ProviderAccountEntity, ProviderMembershipEntity, ProviderEmployeeEntity, ProviderClientEntity, ProviderOfferEntity, ProviderJobEntity, ProviderReviewEntity, ProviderMultiOrderEntity, ProviderProjectPhotoEntity,
          AuthSessionEntity, EmailVerificationEntity,
          AuthRateLimitEntity,
          CustomerFavoriteEntity, CustomerReviewEntity, CustomerReviewImageEntity,
          BoardFilterEntity,
          BoardListingEntity,
          BoardSearchFieldEntity,
          ChatContactEntity,
          ChatMessageEntity,
          ExternalConnectionEntity,
          FavoriteProviderEntity,
          NotificationSettingEntity,
          OrderEntity, BookingPhotoEntity,
          PanelReviewEntity,
          ProviderProfileEntity,
          SettingsSectionEntity,
          UserEntity
        ],
        migrations: [MessageThreads1796083200000, ContactChat1796083200001],
        migrationsRun: true,
        synchronize: config.get<string>("TYPEORM_SYNC", "false") === "true",
        logging: config.get<string>("TYPEORM_LOGGING", "false") === "true"
      })
    })
  ]
})
export class DatabaseModule {}
