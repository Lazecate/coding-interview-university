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
} from '@ant-design/icons';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAppStore } from '../../stores';

const { Sider } = Layout;

const menuItems = [
  {
    key: '/agents',
    icon: <RobotOutlined />,
    label: 'Agent 管理',
  },
  {
    key: '/tools',
    icon: <ToolOutlined />,
    label: '工具管理',
  },
  {
    key: '/skills',
    icon: <ThunderboltOutlined />,
    label: '技能管理',
  },
  {
    key: '/knowledge',
    icon: <DatabaseOutlined />,
    label: '知识库',
  },
  {
    key: '/settings',
    icon: <SettingOutlined />,
    label: '服务设置',
  },
];

interface SidebarProps {
  className?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({ className }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { sidebarCollapsed, theme } = useAppStore();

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
        style={{ height: '100%', borderRight: 0 }}
        theme={theme === 'dark' ? 'dark' : 'light'}
      />
    </Sider>
  );
};

export default Sidebar;
