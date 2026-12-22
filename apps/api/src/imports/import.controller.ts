import { Body, Controller, Delete, Get, HttpCode, Param, Post, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common'
import { FilesInterceptor } from '@nestjs/platform-express'
import { DATE_FORMATS, DELIMITERS, ENCODINGS, type ImportPlanItem } from '@rappen/core'
import multer from 'multer'
import { z } from 'zod'
import { AppError } from '../common/errors.js'
import { Exists } from '../common/exists.guard.js'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { zId } from '../common/zod.pipe.js'
import { ImportService, MAX_FILE_BYTES } from './import.service.js'

const column = z.number().int().min(0).max(200)
const Mapping = z.object({
  delimiter: z.enum(DELIMITERS),
  encoding: z.enum(ENCODINGS),
  dateFormat: z.enum(DATE_FORMATS),
  headerRow: z.number().int().min(0).max(100),
  dateColumn: column,
  textColumns: z.array(column).min(1).max(5),
  amount: z.discriminatedUnion('mode', [
    z.object({ mode: z.literal('signed'), column, inverted: z.boolean() }),
    z.object({ mode: z.literal('separate'), debitColumn: column, creditColumn: column }),
  ]),
  currencyColumn: column.nullable(),
  referenceColumn: column.nullable(),
})
const Plan = z.array(z.object({ accountId: zId.nullable(), mapping: Mapping.nullable() })).max(20)

const readPlan = (json: unknown): ImportPlanItem[] => {
  try {
    return Plan.parse(JSON.parse(typeof json === 'string' ? json : '[]'))
  } catch {
    throw new AppError('invalid')
  }
}
const Upload = () =>
  UseInterceptors(FilesInterceptor('files', 20, { storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_BYTES }, defParamCharset: 'utf8' }))
const toFiles = (files: Express.Multer.File[] | undefined) => {
  if (!files?.length) throw new AppError('invalid')
  return files.map((f) => ({ name: f.originalname, content: f.buffer }))
}

@Controller('imports')
export class ImportController {
  constructor(private readonly imports: ImportService) {}

  @HttpCode(200)
  @Upload()
  @Post('preview')
  preview(@CurrentViewer() viewer: Viewer, @UploadedFiles() files: Express.Multer.File[], @Body('plan') plan: unknown) {
    return this.imports.run(viewer, toFiles(files), readPlan(plan), false)
  }

  @Upload()
  @Post()
  commit(@CurrentViewer() viewer: Viewer, @UploadedFiles() files: Express.Multer.File[], @Body('plan') plan: unknown) {
    return this.imports.run(viewer, toFiles(files), readPlan(plan), true)
  }

  @Get()
  list(@CurrentViewer() viewer: Viewer) {
    return this.imports.batches(viewer)
  }

  @UseGuards(Exists('batch'))
  @HttpCode(204)
  @Delete(':id')
  undo(@CurrentViewer() viewer: Viewer, @Param('id') id: string) {
    return this.imports.undo(viewer, id)
  }
}
