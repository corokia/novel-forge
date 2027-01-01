import { useEffect } from 'react'
import { useNovelsStore } from '@/stores/novels.ts'
import { usePreferencesStore } from '@/stores/preferences.ts'
import { ErrorBoundary } from '@/components/error-boundary.tsx'
import { AppSplash } from '@/components/app-splash.tsx'
import { SettingsDialog } from '@/components/settings/settings-dialog.tsx'
import { DataManagementDialog } from '@/components/data/data-management-dialog.tsx'
import { NovelLibraryPage } from '@/pages/library/novel-library-page.tsx'
import { WorkspacePage } from '@/pages/workspace/workspace-page.tsx'

export default function App() {
  const loaded = useNovelsStore((s) => s.loaded)
  const load = useNovelsStore((s) => s.load)
  const currentNovelId = useNovelsStore((s) => s.currentNovelId)
  const loadPreferences = usePreferencesStore((s) => s.load)

  useEffect(() => {
    void load()
    void loadPreferences()
  }, [load, loadPreferences])

  return (
    <ErrorBoundary>
      {!loaded ? (
        <AppSplash />
      ) : currentNovelId !== null ? (
        <WorkspacePage />
      ) : (
        <NovelLibraryPage />
      )}
      <SettingsDialog />
      <DataManagementDialog />
    </ErrorBoundary>
  )
}
