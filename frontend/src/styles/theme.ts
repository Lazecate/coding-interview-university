/**
 * Ant Design 主题配置
 * 支持亮色、暗色、紧凑三种主题模式
 */
import type { ThemeConfig } from 'antd';

export const lightTheme: ThemeConfig = {
  token: {
    colorPrimary: '#1677FF',
    borderRadius: 6,
    fontSize: 14,
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif",
  },
  components: {
    Button: {
      controlHeight: 36,
    },
    Input: {
      controlHeight: 36,
    },
    Select: {
      controlHeight: 36,
    },
  },
};

export const darkTheme: ThemeConfig = {
  token: {
    colorPrimary: '#1677FF',
    borderRadius: 6,
    fontSize: 14,
    colorBgContainer: '#141414',
    colorBgElevated: '#1f1f1f',
    colorBorder: '#424242',
    colorText: 'rgba(255, 255, 255, 0.88)',
    colorTextSecondary: 'rgba(255, 255, 255, 0.65)',
  },
  components: {
    Button: {
      controlHeight: 36,
    },
    Input: {
      controlHeight: 36,
    },
    Select: {
      controlHeight: 36,
    },
  },
};

export const compactTheme: ThemeConfig = {
  token: {
    colorPrimary: '#1677FF',
    borderRadius: 4,
    fontSize: 12,
    sizeStep: 2,
    sizeUnit: 2,
  },
  components: {
    Button: {
      controlHeight: 28,
    },
    Input: {
      controlHeight: 28,
    },
    Select: {
      controlHeight: 28,
    },
  },
};

export type ThemeMode = 'light' | 'dark' | 'compact';

export const getThemeConfig = (mode: ThemeMode): ThemeConfig => {
  switch (mode) {
    case 'dark':
      return darkTheme;
    case 'compact':
      return compactTheme;
    default:
      return lightTheme;
  }
};
