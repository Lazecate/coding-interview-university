/**
 * Sidebar 组件
 * 侧边导航菜单
 */
import React from 'react';
import { Layout, Menu } from 'antd';
import {
  RobotOutlined,
  ToolOutlined,
  ThunderboltOutlined,
  SettingOutlined,
  DatabaseOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAppStore } from '../../stores';
import { useAuthStore } from '../../stores/authStore';
import type { ResourceType } from '../../types/user';

const { Sider } = Layout;

interface SidebarProps {
  className?: string;
}

interface MenuItem {
  key: string;
  icon: React.ReactNode;
  label: string;
  resource?: ResourceType;
  requireAdmin?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({ className }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { sidebarCollapsed, theme } = useAppStore();
  const { isAdmin, hasPermission } = useAuthStore();

  const allMenuItems: MenuItem[] = [
    {
      key: '/agents',
      icon: <RobotOutlined />,
      label: 'Agent 管理',
      resource: 'agents',
    },
    {
      key: '/tools',
      icon: <ToolOutlined />,
      label: '工具管理',
      resource: 'tools',
    },
    {
      key: '/skills',
      icon: <ThunderboltOutlined />,
      label: '技能管理',
      resource: 'skills',
    },
    {
      key: '/knowledge',
      icon: <DatabaseOutlined />,
      label: '知识库',
      resource: 'knowledge',
    },
    {
      key: '/settings',
      icon: <SettingOutlined />,
      label: '服务设置',
      requireAdmin: true,
    },
    {
      key: '/users',
      icon: <TeamOutlined />,
      label: '用户管理',
      requireAdmin: true,
    },
  ];

  const menuItems = allMenuItems.filter((item) => {
    if (item.requireAdmin) {
      return isAdmin();
    }
    if (item.resource) {
      return hasPermission(item.resource, 'view');
    }
    return true;
  });

  const handleMenuClick = ({ key }: { key: string }) => {
    navigate(key);
  };

  const getSelectedKey = () => {
    if (location.pathname.startsWith('/agent/')) {
      return '/agents';
    }
    return location.pathname;
  };

  return (
    <Sider
      className={className}
      trigger={null}
      collapsible
      collapsed={sidebarCollapsed}
      width={200}
      style={{
        overflow: 'auto',
        background: theme === 'dark' ? '#1f1f1f' : '#fff',
        borderRight: `1px solid ${theme === 'dark' ? '#303030' : '#f0f0f0'}`,
      }}
    >
      <Menu
        mode="inline"
        selectedKeys={[getSelectedKey()]}
        items={menuItems}
        onClick={handleMenuClick}
        style={{ borderRight: 0 }}
        theme={theme === 'dark' ? 'dark' : 'light'}
      />
    </Sider>
  );
};

export default Sidebar;
