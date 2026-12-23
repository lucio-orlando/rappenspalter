import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, UseGuards } from '@nestjs/common'
import type { TagCandidatesDto, TagDto } from '@rappen/core'
import { z } from 'zod'
import { Exists } from '../common/exists.guard.js'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { zDate, zId, ZodPipe } from '../common/zod.pipe.js'
import { TagsService } from './tags.service.js'

const Name = z.object({ name: z.string().trim().min(1).max(40) })
const Period = z.object({ from: zDate, to: zDate }).refine(({ from, to }) => from <= to)
const zIds = z.array(zId).max(500)
const Rows = z.object({ add: zIds, remove: zIds }).refine(({ add, remove }) => add.length + remove.length > 0)

@Controller('tags')
export class TagsController {
  constructor(private readonly tags: TagsService) {}

  @Get()
  list(@CurrentViewer() viewer: Viewer): Promise<TagDto[]> {
    return this.tags.list(viewer)
  }

  @Post()
  create(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(Name)) { name }: z.infer<typeof Name>): Promise<TagDto> {
    return this.tags.create(viewer, name)
  }

  @UseGuards(Exists('tag'))
  @HttpCode(204)
  @Put(':id')
  rename(@Param('id') id: string, @Body(new ZodPipe(Name)) { name }: z.infer<typeof Name>) {
    return this.tags.rename(id, name)
  }

  @UseGuards(Exists('tag'))
  @HttpCode(204)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.tags.remove(id)
  }

  @UseGuards(Exists('tag'))
  @Get(':id/candidates')
  candidates(@CurrentViewer() viewer: Viewer, @Param('id') id: string, @Query(new ZodPipe(Period)) period: z.infer<typeof Period>): Promise<TagCandidatesDto> {
    return this.tags.candidates(viewer, id, period)
  }

  @UseGuards(Exists('tag'))
  @HttpCode(204)
  @Post(':id/rows')
  setRows(@CurrentViewer() viewer: Viewer, @Param('id') id: string, @Body(new ZodPipe(Rows)) body: z.infer<typeof Rows>) {
    return this.tags.setRows(viewer, id, body)
  }
}
