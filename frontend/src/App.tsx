/**
 * 应用主组件
 * 配置路由和布局
 */
import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Container } from './components/layout';
import { AgentPage, ToolPage, SkillPage, SettingsPage } from './pages';
import { AgentViewPage } from './pages/AgentViewPage';
import { ToolCreatorPage } from './pages/ToolCreatorPage';
import { ToolDetailPage } from './pages/ToolDetailPage';
import { ToolTestPage } from './pages/ToolTestPage';
import KnowledgePage from './pages/KnowledgePage';

const App: React.FC = () => {
  return (
    <Container>
      <Routes>
        <Route path="/" element={<Navigate to="/agents" replace />} />
        <Route path="/agents" element={<AgentPage />} />
        <Route path="/agent/:id" element={<AgentViewPage />} />
        <Route path="/tools" element={<ToolPage />} />
        <Route path="/tools/creator" element={<ToolCreatorPage />} />
        <Route path="/tools/:id" element={<ToolDetailPage />} />
        <Route path="/tools/:id/test" element={<ToolTestPage />} />
        <Route path="/skills" element={<SkillPage />} />
        <Route path="/knowledge" element={<KnowledgePage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Routes>
    </Container>
  );
};

export default App;
