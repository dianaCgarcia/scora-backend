// ⚠️ ARCHIVO HUÉRFANO — reemplazado por `src/common/r2/r2.module.ts`
// (ver docs/09_R2_MIGRATION.md). Ya no se importa en app.module.ts.
// Podés borrarlo con seguridad junto con cloudinary.service.ts.
import { Module } from '@nestjs/common';
import { CloudinaryService } from './cloudinary.service';

@Module({
  providers: [CloudinaryService],
})
export class CloudinaryModule {}
