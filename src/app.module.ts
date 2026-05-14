import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { PrismaModule } from './prisma/prisma.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { CollectionsModule } from './collections/collections.module';
import { ItemsModule } from './items/items.module';
import { CloudinaryModule } from './common/cloudinary.module';
import { UploadsModule } from './uploads/uploads.module';
import { EvaluationsModule } from './evaluations/evaluations.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true, 
    }),
    UsersModule, 
    AuthModule, 
    PrismaModule,
    CollectionsModule, 
    ItemsModule,
    CloudinaryModule,
    UploadsModule,
    EvaluationsModule
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
