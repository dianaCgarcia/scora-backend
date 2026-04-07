-- CreateEnum
CREATE TYPE "DetailFieldType" AS ENUM ('STRING', 'MULTI_STRING', 'NUMBER', 'YEAR');

-- DropIndex
DROP INDEX "Item_collectionId_name_key";

-- CreateTable
CREATE TABLE "DetailField" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "type" "DetailFieldType" NOT NULL,
    "collectionId" INTEGER NOT NULL,

    CONSTRAINT "DetailField_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DetailOption" (
    "id" SERIAL NOT NULL,
    "value" TEXT NOT NULL,
    "fieldId" INTEGER NOT NULL,

    CONSTRAINT "DetailOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DetailValue" (
    "id" SERIAL NOT NULL,
    "itemId" INTEGER NOT NULL,
    "fieldId" INTEGER NOT NULL,
    "valueString" TEXT,
    "valueStringArray" TEXT[],
    "valueNumber" DOUBLE PRECISION,

    CONSTRAINT "DetailValue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DetailOption_fieldId_value_key" ON "DetailOption"("fieldId", "value");

-- AddForeignKey
ALTER TABLE "DetailField" ADD CONSTRAINT "DetailField_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "Collection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DetailOption" ADD CONSTRAINT "DetailOption_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "DetailField"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DetailValue" ADD CONSTRAINT "DetailValue_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DetailValue" ADD CONSTRAINT "DetailValue_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "DetailField"("id") ON DELETE CASCADE ON UPDATE CASCADE;
