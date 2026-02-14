/**
 * Container 组件
 * 主内容容器，响应式布局
 */
import React from 'react';
import { Layout } from 'antd';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { useAppStore } from '../../stores';

const { Content } = Layout;

interface ContainerProps {
  children: React.ReactNode;
}

export const Container: React.FC<ContainerProps> = ({ children }) => {
  const { theme } = useAppStore();

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header />
      <Layout>
        <Sidebar />
        <Layout style={{ background: theme === 'dark' ? '#141414' : '#f5f5f5' }}>
          <Content
            style={{
              margin: 16,
              padding: 24,
              background: theme === 'dark' ? '#1f1f1f' : '#fff',
              borderRadius: 8,
              minHeight: 'calc(100vh - 64px - 32px)',
              overflow: 'auto',
            }}
          >
            {children}
          </Content>
        </Layout>
      </Layout>
    </Layout>
  );
};

export default Container;
