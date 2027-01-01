import type { ReactNode } from 'react'
import { Clock, MapPin } from 'lucide-react'
import { formatDateTime, formatWordCount } from '@/lib/utils.ts'
import { useNovelsStore } from '@/stores/novels.ts'
import { useUiStore } from '@/stores/ui.ts'
import { useWorkspaceDataStore } from '@/stores/workspace-data.ts'
import type { CharacterState, EventDto, WorldSettingDto } from '@shared/ipc.ts'
import { Badge } from '@/components/ui/badge.tsx'
import { NovelInfoCard } from './novel-info-card.tsx'

function PanelSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-t border-border pt-3">
      <div className="mb-1.5 text-xs font-medium tracking-wide text-muted-foreground">{title}</div>
      {children}
    </div>
  )
}

function MetaRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <dt className="shrink-0 text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right break-words">{children}</dd>
    </div>
  )
}

function LinkChip({
  label,
  hint,
  onClick,
}: {
  label: string
  hint?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between gap-2 rounded-md border border-border/80 bg-card px-2.5 py-1.5 text-left text-sm transition-colors hover:border-primary/40 hover:bg-accent/50"
    >
      <span className="min-w-0 truncate">{label}</span>
      {hint ? <span className="max-w-24 shrink-0 truncate text-xs text-muted-foreground">{hint}</span> : null}
    </button>
  )
}

function EmptyHint({ text }: { text: string }) {
  return <div className="text-xs text-muted-foreground/80">{text}</div>
}

function stateVariant(state: CharacterState): 'success' | 'warning' | 'outline' | 'default' {
  if (state === '正常') return 'success'
  if (state === '失踪') return 'warning'
  if (state === '死亡') return 'outline'
  return 'default'
}

/** 右侧详情面板：根据当前选中对象展示其详情与关联网络，可点击关联项跳转。 */
export function SelectionPanel() {
  const novel = useNovelsStore((s) => s.novels.find((n) => n.id === s.currentNovelId) ?? null)
  const selection = useUiStore((s) => s.selection)
  const focus = useUiStore((s) => s.focus)
  const { settings, characters, relationships, events, volumes, chapters, loading } =
    useWorkspaceDataStore()

  if (!novel) return null

  if (!selection) {
    return <NovelInfoCard novel={novel} />
  }

  if (loading) {
    return <div className="p-4 text-sm text-muted-foreground">正在加载详情…</div>
  }

  if (selection.type === 'setting') {
    const item = settings.find((s) => s.id === selection.id)
    if (!item) return <MissingHint />
    return <SettingDetail setting={item} onFocus={focus} />
  }

  if (selection.type === 'character') {
    const person = characters.find((c) => c.id === selection.id)
    if (!person) return <MissingHint />
    return <CharacterDetail characterId={person.id} onFocus={focus} />
  }

  if (selection.type === 'relationship') {
    const rel = relationships.find((r) => r.id === selection.id)
    if (!rel) return <MissingHint />
    const source = characters.find((c) => c.id === rel.sourceId)
    const target = characters.find((c) => c.id === rel.targetId)
    return (
      <div className="space-y-4 p-4">
        <div>
          <div className="text-xs font-medium tracking-wide text-muted-foreground">人物关系</div>
          <h3 className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm font-semibold leading-snug">
            <button
              type="button"
              className="hover:text-primary hover:underline"
              onClick={() => source && focus('characters', { type: 'character', id: source.id })}
            >
              {source?.name ?? '未知人物'}
            </button>
            <span className="text-primary">→</span>
            <button
              type="button"
              className="hover:text-primary hover:underline"
              onClick={() => target && focus('characters', { type: 'character', id: target.id })}
            >
              {target?.name ?? '未知人物'}
            </button>
          </h3>
          <Badge variant="outline" className="mt-2">
            {rel.type}
          </Badge>
        </div>
        <PanelSection title="关系描述">
          {rel.description ? (
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground/85">
              {rel.description}
            </p>
          ) : (
            <EmptyHint text="暂无描述" />
          )}
        </PanelSection>
        <dl className="space-y-2 border-t border-border pt-3">
          <MetaRow label="创建时间">{formatDateTime(rel.createdAt)}</MetaRow>
          <MetaRow label="最近更新">{formatDateTime(rel.updatedAt)}</MetaRow>
        </dl>
      </div>
    )
  }

  if (selection.type === 'event') {
    const event = events.find((e) => e.id === selection.id)
    if (!event) return <MissingHint />
    return <EventDetail event={event} onFocus={focus} />
  }

  if (selection.type === 'chapter') {
    const chapter = chapters.find((c) => c.id === selection.id)
    if (!chapter) return <MissingHint />
    const volume = volumes.find((v) => v.id === chapter.volumeId)
    const linkedEvents = events.filter((e) => e.chapterIds.includes(chapter.id))
    return (
      <div className="space-y-4 p-4">
        <div>
          <div className="text-xs font-medium tracking-wide text-muted-foreground">章节信息</div>
          <h3 className="mt-1 font-serif text-base font-semibold leading-snug">{chapter.title}</h3>
          <Badge variant="outline" className="mt-2">
            {volume?.title ?? '未分卷'}
          </Badge>
        </div>
        <dl className="space-y-2">
          <MetaRow label="当前字数">{formatWordCount(chapter.wordCount)} 字</MetaRow>
          <MetaRow label="创建时间">{formatDateTime(chapter.createdAt)}</MetaRow>
          <MetaRow label="最近更新">{formatDateTime(chapter.updatedAt)}</MetaRow>
        </dl>
        <PanelSection title={`关联剧情事件（${linkedEvents.length}）`}>
          {linkedEvents.length ? (
            <div className="space-y-1.5">
              {linkedEvents.map((event) => (
                <LinkChip
                  key={event.id}
                  label={event.name}
                  hint={event.storyTime}
                  onClick={() => focus('events', { type: 'event', id: event.id })}
                />
              ))}
            </div>
          ) : (
            <EmptyHint text="在“剧情事件”中可把事件与本章关联" />
          )}
        </PanelSection>
      </div>
    )
  }

  // volume
  const volume = volumes.find((v) => v.id === selection.id)
  if (!volume) return <MissingHint />
  const volumeChapters = chapters
    .filter((c) => c.volumeId === volume.id)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
  const volumeWords = volumeChapters.reduce((sum, c) => sum + c.wordCount, 0)
  return (
    <div className="space-y-4 p-4">
      <div>
        <div className="text-xs font-medium tracking-wide text-muted-foreground">分卷信息</div>
        <h3 className="mt-1 font-serif text-base font-semibold leading-snug">{volume.title}</h3>
      </div>
      <dl className="space-y-2">
        <MetaRow label="包含章节">{volumeChapters.length} 章</MetaRow>
        <MetaRow label="本卷字数">{formatWordCount(volumeWords)} 字</MetaRow>
        <MetaRow label="创建时间">{formatDateTime(volume.createdAt)}</MetaRow>
      </dl>
      <PanelSection title="章节列表">
        {volumeChapters.length ? (
          <div className="space-y-1.5">
            {volumeChapters.map((chapter) => (
              <LinkChip
                key={chapter.id}
                label={chapter.title}
                hint={`${formatWordCount(chapter.wordCount)} 字`}
                onClick={() => focus('volumes', { type: 'chapter', id: chapter.id })}
              />
            ))}
          </div>
        ) : (
          <EmptyHint text="本卷还没有章节" />
        )}
      </PanelSection>
    </div>
  )
}

function MissingHint() {
  return <div className="p-4 text-sm text-muted-foreground">未找到选中的内容，它可能已被删除。</div>
}

function SettingDetail({
  setting,
  onFocus,
}: {
  setting: WorldSettingDto
  onFocus: ReturnType<typeof useUiStore.getState>['focus']
}) {
  const characters = useWorkspaceDataStore((s) => s.characters)
  const events = useWorkspaceDataStore((s) => s.events)
  const linkedCharacters = characters.filter((c) => setting.characterIds.includes(c.id))
  const linkedEvents = events.filter((e) => setting.eventIds.includes(e.id))
  return (
    <div className="space-y-4 p-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium tracking-wide text-muted-foreground">世界设定</span>
          <Badge variant="outline">{setting.category}</Badge>
        </div>
        <h3 className="mt-1 text-base font-semibold leading-snug">{setting.name}</h3>
      </div>

      {setting.summary ? (
        <p className="rounded-md bg-accent/50 px-3 py-2 text-sm leading-relaxed text-accent-foreground">
          {setting.summary}
        </p>
      ) : null}

      {setting.content ? (
        <PanelSection title="详细内容">
          <p className="max-h-64 overflow-y-auto pr-1 text-sm leading-relaxed whitespace-pre-wrap text-foreground/85">
            {setting.content}
          </p>
        </PanelSection>
      ) : null}

      {setting.tags.length > 0 ? (
        <PanelSection title="标签">
          <div className="flex flex-wrap gap-1.5">
            {setting.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-sm bg-accent px-1.5 py-0.5 text-xs text-accent-foreground"
              >
                #{tag}
              </span>
            ))}
          </div>
        </PanelSection>
      ) : null}

      <PanelSection title={`关联人物（${linkedCharacters.length}）`}>
        {linkedCharacters.length ? (
          <div className="space-y-1.5">
            {linkedCharacters.map((c) => (
              <LinkChip
                key={c.id}
                label={c.name}
                hint={c.identity || c.currentState}
                onClick={() => onFocus('characters', { type: 'character', id: c.id })}
              />
            ))}
          </div>
        ) : (
          <EmptyHint text="暂无关联人物" />
        )}
      </PanelSection>

      <PanelSection title={`关联事件（${linkedEvents.length}）`}>
        {linkedEvents.length ? (
          <div className="space-y-1.5">
            {linkedEvents.map((e) => (
              <LinkChip
                key={e.id}
                label={e.name}
                hint={e.storyTime}
                onClick={() => onFocus('events', { type: 'event', id: e.id })}
              />
            ))}
          </div>
        ) : (
          <EmptyHint text="暂无关联事件" />
        )}
      </PanelSection>

      <dl className="space-y-2 border-t border-border pt-3">
        <MetaRow label="最近更新">{formatDateTime(setting.updatedAt)}</MetaRow>
      </dl>
    </div>
  )
}

function CharacterDetail({
  characterId,
  onFocus,
}: {
  characterId: number
  onFocus: ReturnType<typeof useUiStore.getState>['focus']
}) {
  const characters = useWorkspaceDataStore((s) => s.characters)
  const relationships = useWorkspaceDataStore((s) => s.relationships)
  const settings = useWorkspaceDataStore((s) => s.settings)
  const events = useWorkspaceDataStore((s) => s.events)
  const person = characters.find((c) => c.id === characterId)
  if (!person) return <MissingHint />

  const relatedRelations = relationships.filter(
    (r) => r.sourceId === person.id || r.targetId === person.id,
  )
  const relatedSettings = settings.filter((s) => person.settingIds.includes(s.id))
  const relatedEvents = events.filter((e) => person.eventIds.includes(e.id))

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-start gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent font-serif text-lg font-semibold text-accent-foreground">
          {person.name.slice(0, 1)}
        </div>
        <div className="min-w-0">
          <div className="text-xs font-medium tracking-wide text-muted-foreground">人物档案</div>
          <div className="mt-0.5 flex items-center gap-2">
            <h3 className="truncate text-base font-semibold">{person.name}</h3>
            <Badge variant={stateVariant(person.currentState)}>{person.currentState}</Badge>
          </div>
          {person.aliases ? (
            <div className="mt-0.5 text-xs text-muted-foreground">别名：{person.aliases}</div>
          ) : null}
        </div>
      </div>

      <dl className="space-y-2">
        <MetaRow label="身份">{person.identity || '—'}</MetaRow>
        <MetaRow label="所属势力">{person.faction || '—'}</MetaRow>
        <MetaRow label="性别 / 年龄">
          {[person.gender, person.age].filter(Boolean).join(' · ') || '—'}
        </MetaRow>
      </dl>

      {person.tags.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {person.tags.map((tag) => (
            <span key={tag} className="rounded-sm bg-accent px-1.5 py-0.5 text-xs text-accent-foreground">
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      {(
        [
          ['外貌特征', person.appearance],
          ['性格特点', person.personality],
          ['人物经历', person.background],
          ['能力特长', person.abilities],
          ['持有物品', person.possessions],
          ['作者备注', person.notes],
        ] as const
      )
        .filter(([, value]) => value.trim() !== '')
        .map(([label, value]) => (
          <PanelSection key={label} title={label}>
            <p className="max-h-40 overflow-y-auto pr-1 text-sm leading-relaxed whitespace-pre-wrap text-foreground/85">
              {value}
            </p>
          </PanelSection>
        ))}

      <PanelSection title={`人物关系（${relatedRelations.length}）`}>
        {relatedRelations.length ? (
          <div className="space-y-1.5">
            {relatedRelations.map((rel) => {
              const outgoing = rel.sourceId === person.id
              const otherId = outgoing ? rel.targetId : rel.sourceId
              const other = characters.find((c) => c.id === otherId)
              return (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onFocus('relationships', { type: 'relationship', id: rel.id })}
                  className="flex w-full items-center justify-between gap-2 rounded-md border border-border/80 bg-card px-2.5 py-1.5 text-left text-sm transition-colors hover:border-primary/40 hover:bg-accent/50"
                >
                  <span className="min-w-0 truncate">
                    {outgoing ? '→' : '←'} {other?.name ?? '未知人物'}
                  </span>
                  <Badge variant="outline" className="shrink-0">
                    {rel.type}
                  </Badge>
                </button>
              )
            })}
          </div>
        ) : (
          <EmptyHint text="尚未建立人物关系" />
        )}
      </PanelSection>

      <PanelSection title={`参与事件（${relatedEvents.length}）`}>
        {relatedEvents.length ? (
          <div className="space-y-1.5">
            {relatedEvents.map((event) => (
              <LinkChip
                key={event.id}
                label={event.name}
                hint={event.storyTime}
                onClick={() => onFocus('events', { type: 'event', id: event.id })}
              />
            ))}
          </div>
        ) : (
          <EmptyHint text="尚未参与已记录的剧情事件" />
        )}
      </PanelSection>

      <PanelSection title={`关联设定（${relatedSettings.length}）`}>
        {relatedSettings.length ? (
          <div className="space-y-1.5">
            {relatedSettings.map((setting) => (
              <LinkChip
                key={setting.id}
                label={setting.name}
                hint={setting.category}
                onClick={() => onFocus('settings', { type: 'setting', id: setting.id })}
              />
            ))}
          </div>
        ) : (
          <EmptyHint text="尚未关联世界设定" />
        )}
      </PanelSection>
    </div>
  )
}

function EventDetail({
  event,
  onFocus,
}: {
  event: EventDto
  onFocus: ReturnType<typeof useUiStore.getState>['focus']
}) {
  const characters = useWorkspaceDataStore((s) => s.characters)
  const settings = useWorkspaceDataStore((s) => s.settings)
  const chapters = useWorkspaceDataStore((s) => s.chapters)
  const volumes = useWorkspaceDataStore((s) => s.volumes)

  const participants = characters.filter((c) => event.characterIds.includes(c.id))
  const relatedSettings = settings.filter((s) => event.settingIds.includes(s.id))
  const relatedChapters = chapters.filter((c) => event.chapterIds.includes(c.id))

  return (
    <div className="space-y-4 p-4">
      <div>
        <div className="text-xs font-medium tracking-wide text-muted-foreground">剧情事件</div>
        <h3 className="mt-1 text-base font-semibold leading-snug">{event.name}</h3>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {event.tags.map((tag) => (
            <span key={tag} className="rounded-sm bg-accent px-1.5 py-0.5 text-xs text-accent-foreground">
              #{tag}
            </span>
          ))}
        </div>
      </div>

      <dl className="space-y-2">
        <MetaRow label="虚构时间">
          <span className="inline-flex items-center justify-end gap-1">
            <Clock className="size-3.5 text-muted-foreground" />
            {event.storyTime || '—'}
          </span>
        </MetaRow>
        <MetaRow label="发生地点">
          <span className="inline-flex items-center justify-end gap-1">
            <MapPin className="size-3.5 text-muted-foreground" />
            {event.location || '—'}
          </span>
        </MetaRow>
        <MetaRow label="时间顺序值">{event.timeOrder}</MetaRow>
      </dl>

      {event.description ? (
        <PanelSection title="事件经过">
          <p className="max-h-56 overflow-y-auto pr-1 text-sm leading-relaxed whitespace-pre-wrap text-foreground/85">
            {event.description}
          </p>
        </PanelSection>
      ) : null}

      <PanelSection title={`参与人物（${participants.length}）`}>
        {participants.length ? (
          <div className="space-y-1.5">
            {participants.map((c) => (
              <LinkChip
                key={c.id}
                label={c.name}
                hint={c.identity || c.currentState}
                onClick={() => onFocus('characters', { type: 'character', id: c.id })}
              />
            ))}
          </div>
        ) : (
          <EmptyHint text="未关联人物" />
        )}
      </PanelSection>

      <PanelSection title={`相关势力与设定（${relatedSettings.length}）`}>
        {relatedSettings.length ? (
          <div className="space-y-1.5">
            {relatedSettings.map((s) => (
              <LinkChip
                key={s.id}
                label={s.name}
                hint={s.category}
                onClick={() => onFocus('settings', { type: 'setting', id: s.id })}
              />
            ))}
          </div>
        ) : (
          <EmptyHint text="未关联设定" />
        )}
      </PanelSection>

      <PanelSection title={`关联章节（${relatedChapters.length}）`}>
        {relatedChapters.length ? (
          <div className="space-y-1.5">
            {relatedChapters.map((ch) => {
              const volume = volumes.find((v) => v.id === ch.volumeId)
              return (
                <LinkChip
                  key={ch.id}
                  label={ch.title}
                  hint={volume?.title ?? '未分卷'}
                  onClick={() => onFocus('volumes', { type: 'chapter', id: ch.id })}
                />
              )
            })}
          </div>
        ) : (
          <EmptyHint text="未关联章节" />
        )}
      </PanelSection>
    </div>
  )
}
