/**
 * 路由守卫组件
 */
import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Spin, Result, Button } from 'antd';
import { useAuthStore } from '../../stores/authStore';
import { authApi } from '../../api/endpoints/auth';
import type { ResourceType, ActionType } from '../../types/user';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireAdmin?: boolean;
  resource?: ResourceType;
  action?: ActionType;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ 
  children, 
  requireAdmin = false,
  resource,
  action = 'view',
}) => {
  const location = useLocation();
  const { isAuthenticated, user, setAuth, clearAuth, hasPermission, isAdmin } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [valid, setValid] = useState(false);

  useEffect(() => {
    const validateAuth = async () => {
      if (!isAuthenticated) {
        setLoading(false);
        return;
      }

      try {
        const currentUser = await authApi.getCurrentUser();
        const permissions = await authApi.getCurrentUserPermissions();
        setAuth(currentUser, useAuthStore.getState().token || '', permissions);
        setValid(true);
      } catch {
        clearAuth();
        setValid(false);
      } finally {
        setLoading(false);
      }
    };

    validateAuth();
  }, [isAuthenticated, setAuth, clearAuth]);

  if (loading) {
    return (
      <div
        style={{
          height: '100vh',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <Spin size="large" />
      </div>
    );
  }

  if (!isAuthenticated || !valid) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requireAdmin && !isAdmin()) {
    return (
      <Result
        status="403"
        title="权限不足"
        subTitle="您没有权限访问此页面，请联系管理员"
        extra={
          <Button type="primary" onClick={() => window.history.back()}>
            返回
          </Button>
        }
      />
    );
  }

  if (resource && !hasPermission(resource, action)) {
    return (
      <Result
        status="403"
        title="权限不足"
        subTitle={`您没有权限访问此资源 (${resource}/${action})，请联系管理员`}
        extra={
          <Button type="primary" onClick={() => window.history.back()}>
            返回
          </Button>
        }
      />
    );
  }

  return <>{children}</>;
};

export default ProtectedRoute;
