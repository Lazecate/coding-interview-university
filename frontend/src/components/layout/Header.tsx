/**
 * Header 组件
 * 顶部导航栏
 */
import React, { useState } from 'react';
import { Layout, Button, Dropdown, Space, Avatar, Typography, Menu } from 'antd';
import {
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SunOutlined,
  MoonOutlined,
  UserOutlined,
  LogoutOutlined,
  TeamOutlined,
  LockOutlined,
} from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { useAppStore } from '../../stores';
import { useAuthStore } from '../../stores/authStore';
import { useNavigate } from 'react-router-dom';
import type { ThemeMode } from '../../styles/theme';
import ChangePasswordModal from '../auth/ChangePasswordModal';

const { Header: AntHeader } = Layout;
const { Text } = Typography;

const themeOptions: { key: ThemeMode; label: string; icon: React.ReactNode }[] = [
  { key: 'light', label: '亮色', icon: <SunOutlined /> },
  { key: 'dark', label: '暗色', icon: <MoonOutlined /> },
  { key: 'compact', label: '紧凑', icon: <SunOutlined /> },
];

interface HeaderProps {
  className?: string;
}

export const Header: React.FC<HeaderProps> = ({ className }) => {
  const { theme, setTheme, sidebarCollapsed, toggleSidebar } = useAppStore();
  const { user, clearAuth, isAdmin } = useAuthStore();
  const navigate = useNavigate();
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  const themeMenuItems: MenuProps['items'] = themeOptions.map((option) => ({
    key: option.key,
    label: (
      <Space>
        {option.icon}
        {option.label}
      </Space>
    ),
    onClick: () => setTheme(option.key),
  }));

  const handleLogout = () => {
    clearAuth();
    navigate('/login');
  };

  const userMenuItems: MenuProps['items'] = [
    {
      key: 'user-info',
      label: (
        <div style={{ padding: '4px 0' }}>
          <Text strong>{user?.displayName || user?.username}</Text>
          <br />
          <Text type="secondary" style={{ fontSize: 12 }}>
            {user?.role === 'admin' ? '管理员' : '普通用户'}
          </Text>
        </div>
      ),
      disabled: true,
    },
    {
      type: 'divider' as const,
    },
    {
      key: 'change-password',
      icon: <LockOutlined />,
      label: '修改密码',
      onClick: () => setPasswordModalOpen(true),
    },
    ...(isAdmin()
      ? [
          {
            type: 'divider' as const,
          },
          {
            key: 'users',
            icon: <TeamOutlined />,
            label: '用户管理',
            onClick: () => navigate('/users'),
          },
        ]
      : []),
    {
      type: 'divider' as const,
    },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: '退出登录',
      danger: true,
      onClick: handleLogout,
    },
  ];

  return (
    <AntHeader
      className={className}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 16px',
        background: theme === 'dark' ? '#141414' : '#fff',
        borderBottom: '1px solid #f0f0f0',
      }}
    >
      <Space>
        <Button
          type="text"
          icon={sidebarCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
          onClick={toggleSidebar}
        />
      </Space>

      <Space>
        <Dropdown menu={{ items: themeMenuItems }} trigger={['click']}>
          <Button type="text" icon={theme === 'dark' ? <MoonOutlined /> : <SunOutlined />}>
            主题
          </Button>
        </Dropdown>

        <Dropdown menu={{ items: userMenuItems }} trigger={['click']}>
          <div style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Avatar
              size="small"
              icon={<UserOutlined />}
              style={{ backgroundColor: user?.role === 'admin' ? '#f56a00' : '#1890ff' }}
            />
            <Text>{user?.displayName || user?.username}</Text>
          </div>
        </Dropdown>
      </Space>

      <ChangePasswordModal
        open={passwordModalOpen}
        onCancel={() => setPasswordModalOpen(false)}
      />
    </AntHeader>
  );
};

export default Header;
