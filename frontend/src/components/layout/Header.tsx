/**
 * Header 组件
 * 顶部导航栏，包含 Logo、主题切换、用户信息
 */
import React from 'react';
import { Layout, Button, Space, Dropdown } from 'antd';
import {
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SunOutlined,
  MoonOutlined,
  UserOutlined,
} from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { useAppStore } from '../../stores';
import type { ThemeMode } from '../../styles/theme';

const { Header: AntHeader } = Layout;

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

  const userMenuItems: MenuProps['items'] = [
    { key: 'profile', label: '个人设置' },
    { key: 'logout', label: '退出登录' },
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
        <span style={{ fontSize: 18, fontWeight: 600 }}>Utenon</span>
      </Space>

      <Space>
        <Dropdown menu={{ items: themeMenuItems }} trigger={['click']}>
          <Button type="text" icon={theme === 'dark' ? <MoonOutlined /> : <SunOutlined />}>
            主题
          </Button>
        </Dropdown>

        <Dropdown menu={{ items: userMenuItems }} trigger={['click']}>
          <Button type="text" icon={<UserOutlined />}>
            用户
          </Button>
        </Dropdown>
      </Space>
    </AntHeader>
  );
};

export default Header;
