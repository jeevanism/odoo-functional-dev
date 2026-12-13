import { useEffect, useState } from 'react';
import { ALL_LESSONS, getLessonById } from './data/lessons';
import versionPin from './data/generated/version_pin.json';
import { AppView } from './types/curriculum';
import { TopNav } from './components/TopNav';
import { CurriculumHome } from './components/CurriculumHome';
import { LessonView } from './components/LessonView';
import { ModelMapView } from './components/ModelMapView';
import { MigrationView } from './components/MigrationView';
import { TroubleshootingView } from './components/TroubleshootingView';
import { GeneratorsView, GeneratorTab } from './components/GeneratorsView';

const STORAGE_COMPLETED_KEY = 'odoo20_handbook_completed_v1';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('curriculum');
  const [activeLessonId, setActiveLessonId] = useState<string>(ALL_LESSONS[0].id);
  const [generatorTab, setGeneratorTab] = useState<GeneratorTab>('ir-access');

  const [completedLessons, setCompletedLessons] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_COMPLETED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_COMPLETED_KEY, JSON.stringify(completedLessons));
    } catch {
      // Ignore
    }
  }, [completedLessons]);

  const handleOpenLesson = (lessonId: string) => {
    setActiveLessonId(lessonId);
    setActiveView('lesson');
  };

  const handleToggleComplete = (lessonId: string) => {
    setCompletedLessons((prev) =>
      prev.includes(lessonId) ? prev.filter((id) => id !== lessonId) : [...prev, lessonId]
    );
  };

  const handleOpenGenerator = (tab: GeneratorTab) => {
    setGeneratorTab(tab);
    setActiveView('generators');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (view: AppView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePrimaryAction = () => {
    const nextIncomplete = ALL_LESSONS.find((l) => !completedLessons.includes(l.id)) ?? ALL_LESSONS[0];
    handleOpenLesson(nextIncomplete.id);
  };

  const activeLesson = getLessonById(activeLessonId) ?? ALL_LESSONS[0];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA] text-slate-900">
      <TopNav
        activeView={activeView}
        onNavigate={handleNavigate}
        onPrimaryAction={handlePrimaryAction}
        primaryLabel={completedLessons.length > 0 ? 'Continue Learning' : 'Start Module 01'}
      />

      <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
        {activeView === 'curriculum' && (
          <CurriculumHome
            completedLessons={completedLessons}
            onOpenLesson={handleOpenLesson}
            onNavigate={handleNavigate}
          />
        )}

        {activeView === 'lesson' && (
          <LessonView
            lesson={activeLesson}
            defaultLens="split"
            isCompleted={completedLessons.includes(activeLesson.id)}
            onToggleComplete={handleToggleComplete}
            onSelectLesson={handleOpenLesson}
            onBackToCurriculum={() => handleNavigate('curriculum')}
            onNavigate={handleNavigate}
          />
        )}

        {activeView === 'model-map' && (
          <ModelMapView onOpenLesson={handleOpenLesson} />
        )}

        {activeView === 'migration' && (
          <MigrationView onOpenGenerator={handleOpenGenerator} />
        )}

        {activeView === 'troubleshoot' && (
          <TroubleshootingView onOpenLesson={handleOpenLesson} />
        )}

        {activeView === 'generators' && (
          <GeneratorsView key={generatorTab} initialTab={generatorTab} />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-display font-semibold text-slate-800">
              Odoo 20 Engineering Handbook
            </span>
            <span aria-hidden="true">&middot;</span>
            <span>100% Community Edition (CE)</span>
            <span aria-hidden="true">&middot;</span>
            <span className="font-mono text-slate-600">
              Pinned {versionPin.odooVersion} ({versionPin.odooShortSha})
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => handleNavigate('model-map')}
              className="hover:text-slate-900 transition-colors"
            >
              Model Map
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('migration')}
              className="hover:text-slate-900 transition-colors"
            >
              v20 Migration
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('troubleshoot')}
              className="hover:text-slate-900 transition-colors"
            >
              Error Hub
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('generators')}
              className="hover:text-slate-900 transition-colors"
            >
              Generators
            </button>
            <a href="/llms.txt" className="hover:text-slate-900 transition-colors font-mono">
              llms.txt
            </a>
            <a href="/odoo20.cursorrules" className="hover:text-slate-900 transition-colors font-mono">
              .cursorrules
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
