import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LiquidAppShell } from './components/liquid/LiquidAppShell';
import { AuthPage } from './pages/AuthPage';
import { OverviewPage } from './pages/OverviewPage';
import { ChatPage } from './pages/ChatPage';

// Lazy-load secondary studios, PDF viewer & heavy 3D/chart modules to keep initial login & chat bundles lean
const DocumentsPage = lazy(() => import('./pages/DocumentsPage').then((m) => ({ default: m.DocumentsPage })));
const NotebooksPage = lazy(() => import('./pages/NotebooksPage').then((m) => ({ default: m.NotebooksPage })));
const QuizStudioPage = lazy(() => import('./pages/QuizStudioPage').then((m) => ({ default: m.QuizStudioPage })));
const FlashcardsPage = lazy(() => import('./pages/FlashcardsPage').then((m) => ({ default: m.FlashcardsPage })));
const StudyPlannerPage = lazy(() => import('./pages/StudyPlannerPage').then((m) => ({ default: m.StudyPlannerPage })));
const KnowledgeUniversePage = lazy(() => import('./pages/KnowledgeUniversePage').then((m) => ({ default: m.KnowledgeUniversePage })));
const VisualLearningLabPage = lazy(() => import('./pages/VisualLearningLabPage').then((m) => ({ default: m.VisualLearningLabPage })));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })));
const BookmarksPage = lazy(() => import('./pages/PersonalPages').then((m) => ({ default: m.BookmarksPage })));
const HistoryPage = lazy(() => import('./pages/PersonalPages').then((m) => ({ default: m.HistoryPage })));
const SettingsPage = lazy(() => import('./pages/PersonalPages').then((m) => ({ default: m.SettingsPage })));

function RouteFallback() {
  return (
    <div className="p-8 text-sm text-[var(--ink-secondary)]">
      Loading workspace module...
    </div>
  );
}

function AppRoutes() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen liquid-env-base text-[var(--ink-secondary)] flex items-center justify-center text-sm font-semibold">
        Initializing PDFGPT — Beyond Pages. Beyond Possibilities...
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route element={<LiquidAppShell />}>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/chat" element={<ChatPage defaultMode="quick_answer" pageTitle="AI Research & Learning Chat" />} />
          <Route path="/tutor" element={<ChatPage defaultMode="socratic_tutor" pageTitle="Personalized AI Tutor" />} />
          <Route path="/documents" element={<DocumentsPage />} />
          <Route path="/documents/:docId" element={<DocumentsPage />} />
          <Route path="/notebooks" element={<NotebooksPage />} />
          <Route path="/quizzes" element={<QuizStudioPage examMode={false} />} />
          <Route path="/exam-prep" element={<QuizStudioPage examMode={true} />} />
          <Route path="/flashcards" element={<FlashcardsPage />} />
          <Route path="/study-planner" element={<StudyPlannerPage />} />
          <Route path="/knowledge-universe" element={<KnowledgeUniversePage />} />
          <Route path="/visual-lab" element={<VisualLearningLabPage defaultType="binary_tree" title="3D Concept Lab" />} />
          <Route path="/mind-maps" element={<VisualLearningLabPage defaultType="mind_map" title="Spatial Mind Maps" />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/bookmarks" element={<BookmarksPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
