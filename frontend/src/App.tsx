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
import LoginPage from './pages/LoginPage';
import UserPage from './pages/UserPage';
import ProtectedRoute from './components/auth/ProtectedRoute';

const App: React.FC = () => {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <Container>
              <Routes>
                <Route path="/" element={<Navigate to="/agents" replace />} />
                <Route 
                  path="/agents" 
                  element={
                    <ProtectedRoute resource="agents" action="view">
                      <AgentPage />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/agent/:id" 
                  element={
                    <ProtectedRoute resource="agent-detail" action="use">
                      <AgentViewPage />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/tools" 
                  element={
                    <ProtectedRoute resource="tools" action="view">
                      <ToolPage />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/tools/creator" 
                  element={
                    <ProtectedRoute resource="tools" action="edit">
                      <ToolCreatorPage />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/tools/:id" 
                  element={
                    <ProtectedRoute resource="tools" action="view">
                      <ToolDetailPage />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/tools/:id/test" 
                  element={
                    <ProtectedRoute resource="tools" action="use">
                      <ToolTestPage />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/skills" 
                  element={
                    <ProtectedRoute resource="skills" action="view">
                      <SkillPage />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/knowledge" 
                  element={
                    <ProtectedRoute resource="knowledge" action="view">
                      <KnowledgePage />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/settings" 
                  element={
                    <ProtectedRoute requireAdmin>
                      <SettingsPage />
                    </ProtectedRoute>
                  } 
                />
                <Route
                  path="/users"
                  element={
                    <ProtectedRoute requireAdmin>
                      <UserPage />
                    </ProtectedRoute>
                  }
                />
              </Routes>
            </Container>
          </ProtectedRoute>
        }
      />
    </Routes>
  );
};

export default App;
