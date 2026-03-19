import { RatingType } from "@prisma/client";
import { IsEnum, IsString, MinLength } from "class-validator";

export class CreateCollectionDto {
    @IsString()
    @MinLength(3)
    name: string;

    @IsEnum(RatingType)
    ratingType: RatingType;
}
