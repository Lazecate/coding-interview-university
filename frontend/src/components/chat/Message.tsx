/**
 * Message 组件
 * 消息展示组件，支持用户/Agent/系统/错误消息
 * 支持 Markdown 渲染（表格、代码块、列表等）
 * 支持复制和语音播放
 * 支持图表数据渲染（chartData）
 */
import React, { useState, useEffect, useCallback } from 'react';
import { Card, Typography, Space, Tag, Tooltip, Button, Slider, message as antdMessage } from 'antd';
import {
  UserOutlined,
  RobotOutlined,
  InfoCircleOutlined,
  CloseCircleOutlined,
  CopyOutlined,
  SoundOutlined,
  PauseOutlined,
} from '@ant-design/icons';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import type { Message, MessageRole, ChartData } from '../../types';

const { Text } = Typography;

const roleConfig: Record<MessageRole, { icon: React.ReactNode; color: string; label: string }> = {
  user: { icon: <UserOutlined />, color: '#1677FF', label: '用户' },
  agent: { icon: <RobotOutlined />, color: '#52C41A', label: 'Agent' },
  system: { icon: <InfoCircleOutlined />, color: '#FAAD14', label: '系统' },
  error: { icon: <CloseCircleOutlined />, color: '#FF4D4F', label: '错误' },
};

/**
 * 图表颜色配置
 */
const CHART_COLORS = ['#1677FF', '#52C41A', '#FAAD14', '#FF4D4F', '#722ED1', '#13C2C2', '#EB2F96', '#FA541C'];

/**
 * 图表渲染组件
 * @param chartData - 图表数据
 * @returns 渲染的图表组件
 */
const ChartRenderer: React.FC<{ chartData: ChartData }> = ({ chartData }) => {
  if (!chartData) return null;

  // 处理 data 格式（直接的数据数组）
  if (chartData.data && Array.isArray(chartData.data)) {
    const data = chartData.data;
    const keys = data.length > 0 ? Object.keys(data[0]).filter(k => k !== 'name' && k !== 'label') : [];
    const nameKey = Object.keys(data[0] || {}).find(k => k === 'name' || k === 'label') || 'name';
    const chartType = chartData.type || 'bar';

    return (
      <div style={{ width: '100%', height: 300, margin: '12px 0' }}>
        <ResponsiveContainer>
          {chartType === 'line' ? (
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey={nameKey} />
              <YAxis />
              <RechartsTooltip />
              <Legend />
              {keys.map((key, index) => (
                <Line
                  key={key}
                  type="monotone"
                  dataKey={key}
                  stroke={CHART_COLORS[index % CHART_COLORS.length]}
                  strokeWidth={2}
                />
              ))}
            </LineChart>
          ) : chartType === 'area' ? (
            <AreaChart data={data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey={nameKey} />
              <YAxis />
              <RechartsTooltip />
              <Legend />
              {keys.map((key, index) => (
                <Area
                  key={key}
                  type="monotone"
                  dataKey={key}
                  fill={CHART_COLORS[index % CHART_COLORS.length]}
                  stroke={CHART_COLORS[index % CHART_COLORS.length]}
                  fillOpacity={0.3}
                />
              ))}
            </AreaChart>
          ) : chartType === 'pie' ? (
            <PieChart>
              <Pie
                data={data}
                dataKey={keys[0] || 'value'}
                nameKey={nameKey}
                cx="50%"
                cy="50%"
                outerRadius={80}
                label
              >
                {data.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                ))}
              </Pie>
              <RechartsTooltip />
              <Legend />
            </PieChart>
          ) : (
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey={nameKey} />
              <YAxis />
              <RechartsTooltip />
              <Legend />
              {keys.map((key, index) => (
                <Bar
                  key={key}
                  dataKey={key}
                  fill={CHART_COLORS[index % CHART_COLORS.length]}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    );
  }

  // 处理 labels + datasets 格式
  if (chartData.labels && chartData.datasets) {
    const { labels, datasets } = chartData;
    const transformedData = labels.map((label, index) => {
      const point: Record<string, any> = { name: label };
      datasets.forEach((dataset) => {
        point[dataset.label || 'value'] = dataset.data[index];
      });
      return point;
    });

    const chartType = datasets[0]?.type || chartData.type || 'bar';

    return (
      <div style={{ width: '100%', height: 300, margin: '12px 0' }}>
        <ResponsiveContainer>
          {chartType === 'line' ? (
            <LineChart data={transformedData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <RechartsTooltip />
              <Legend />
              {datasets.map((dataset, index) => (
                <Line
                  key={index}
                  type="monotone"
                  dataKey={dataset.label || 'value'}
                  stroke={dataset.borderColor || CHART_COLORS[index % CHART_COLORS.length]}
                  strokeWidth={2}
                />
              ))}
            </LineChart>
          ) : chartType === 'area' ? (
            <AreaChart data={transformedData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <RechartsTooltip />
              <Legend />
              {datasets.map((dataset, index) => (
                <Area
                  key={index}
                  type="monotone"
                  dataKey={dataset.label || 'value'}
                  fill={dataset.backgroundColor || CHART_COLORS[index % CHART_COLORS.length]}
                  stroke={dataset.borderColor || CHART_COLORS[index % CHART_COLORS.length]}
                  fillOpacity={0.3}
                />
              ))}
            </AreaChart>
          ) : chartType === 'pie' ? (
            <PieChart>
              <Pie
                data={transformedData}
                dataKey={datasets[0]?.label || 'value'}
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={80}
                label
              >
                {transformedData.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                ))}
              </Pie>
              <RechartsTooltip />
              <Legend />
            </PieChart>
          ) : (
            <BarChart data={transformedData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <RechartsTooltip />
              <Legend />
              {datasets.map((dataset, index) => (
                <Bar
                  key={index}
                  dataKey={dataset.label || 'value'}
                  fill={dataset.backgroundColor || CHART_COLORS[index % CHART_COLORS.length]}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div style={{ padding: 16, background: '#f5f5f5', borderRadius: 8, margin: '12px 0' }}>
      <Text type="secondary">图表数据格式不正确，无法渲染</Text>
    </div>
  );
};

const parseTable = (tableText: string, keyBase: number): React.ReactNode => {
  const lines = tableText.trim().split('\n');
  if (lines.length < 2) return tableText;

  const headerLine = lines[0];
  const separatorLine = lines[1];
  const bodyLines = lines.slice(2);

  if (!separatorLine.includes('|') || !separatorLine.includes('-')) {
    return tableText;
  }

  const parseRow = (line: string) => {
    return line.split('|').map(cell => cell.trim()).filter(cell => cell !== '');
  };

  const headers = parseRow(headerLine);
  const rows = bodyLines.map(parseRow);

  return (
    <div key={keyBase} style={{ overflowX: 'auto', margin: '12px 0' }}>
      <table style={{
        width: '100%',
        borderCollapse: 'collapse',
        fontSize: 14,
      }}>
        <thead>
          <tr>
            {headers.map((header, i) => (
              <th key={i} style={{
                border: '1px solid #d9d9d9',
                padding: '8px 12px',
                background: '#fafafa',
                textAlign: 'left',
                fontWeight: 600,
              }}>
                {renderInline(header)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j} style={{
                  border: '1px solid #d9d9d9',
                  padding: '8px 12px',
                }}>
                  {renderInline(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const parseBlockquote = (lines: string[], keyBase: number): React.ReactNode => {
  return (
    <blockquote
      key={keyBase}
      style={{
        borderLeft: '4px solid #1677FF',
        margin: '12px 0',
        paddingLeft: 16,
        color: '#666',
        background: '#f6f8fa',
        padding: '12px 16px',
        borderRadius: '0 4px 4px 0',
      }}
    >
      {lines.map((line, i) => (
        <div key={i}>{renderInline(line.replace(/^>\s*/, ''))}</div>
      ))}
    </blockquote>
  );
};

const parseList = (lines: string[], keyBase: number, ordered: boolean): React.ReactNode => {
  const items = lines.map((line, i) => {
    const content = line.replace(/^(\d+\.\s*|[-*+]\s*)/, '');
    return (
      <li key={i} style={{ marginBottom: 4 }}>
        {renderInline(content)}
      </li>
    );
  });

  if (ordered) {
    return <ol key={keyBase} style={{ margin: '12px 0', paddingLeft: 24 }}>{items}</ol>;
  }
  return <ul key={keyBase} style={{ margin: '12px 0', paddingLeft: 24 }}>{items}</ul>;
};

const renderMarkdown = (content: string): React.ReactNode => {
  if (!content) return null;

  const parts: React.ReactNode[] = [];
  let key = 0;

  const lines = content.split('\n');
  let i = 0;
  let lastText = '';

  const flushText = () => {
    if (lastText) {
      parts.push(<span key={key++}>{renderInline(lastText)}</span>);
      lastText = '';
    }
  };

  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith('```')) {
      flushText();
      const lang = line.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      parts.push(
        <pre
          key={key++}
          style={{
            background: '#1e1e1e',
            color: '#d4d4d4',
            padding: '16px',
            borderRadius: 8,
            overflow: 'auto',
            fontSize: 13,
            lineHeight: 1.5,
            margin: '12px 0',
          }}
        >
          {lang && (
            <div style={{ color: '#888', fontSize: 12, marginBottom: 8 }}>
              {lang}
            </div>
          )}
          <code style={{ whiteSpace: 'pre', fontFamily: 'Monaco, Menlo, monospace' }}>
            {codeLines.join('\n')}
          </code>
        </pre>
      );
      continue;
    }

    if (line.includes('|') && lines[i + 1]?.includes('|') && lines[i + 1]?.includes('-')) {
      flushText();
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].includes('|')) {
        tableLines.push(lines[i]);
        i++;
      }
      parts.push(parseTable(tableLines.join('\n'), key++));
      continue;
    }

    if (line.startsWith('>')) {
      flushText();
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].startsWith('>')) {
        quoteLines.push(lines[i]);
        i++;
      }
      parts.push(parseBlockquote(quoteLines, key++));
      continue;
    }

    if (/^(\d+\.\s|[-*+]\s)/.test(line)) {
      flushText();
      const isOrdered = /^\d+\.\s/.test(line);
      const listLines: string[] = [];
      const pattern = isOrdered ? /^\d+\.\s/ : /^[-*+]\s/;
      while (i < lines.length && pattern.test(lines[i])) {
        listLines.push(lines[i]);
        i++;
      }
      parts.push(parseList(listLines, key++, isOrdered));
      continue;
    }

    if (/^#{1,6}\s/.test(line)) {
      flushText();
      const level = line.match(/^(#+)/)?.[1]?.length || 1;
      const text = line.replace(/^#+\s*/, '');
      const sizes: Record<number, number> = { 1: 24, 2: 20, 3: 18, 4: 16, 5: 14, 6: 14 };
      parts.push(
        <div
          key={key++}
          style={{
            fontSize: sizes[level] || 16,
            fontWeight: level <= 2 ? 600 : 500,
            margin: '16px 0 8px 0',
            color: '#1a1a1a',
          }}
        >
          {renderInline(text)}
        </div>
      );
      i++;
      continue;
    }

    if (line.trim() === '') {
      lastText += '\n';
    } else {
      lastText += (lastText && !lastText.endsWith('\n') ? '\n' : '') + line;
    }
    i++;
  }

  flushText();

  return parts.length > 0 ? parts : content;
};

const renderInline = (text: string): React.ReactNode => {
  if (!text) return null;

  const parts: React.ReactNode[] = [];
  let key = 0;
  let remaining = text;

  interface Match {
    index: number;
    length: number;
    type: string;
    content: string[];
  }

  const findImageMatch = (str: string): Match | null => {
    const imageStart = str.indexOf('![');
    if (imageStart === -1) return null;
    
    const altStart = imageStart + 2;
    const altEnd = str.indexOf('](', altStart);
    if (altEnd === -1) return null;
    
    const alt = str.slice(altStart, altEnd);
    const srcStart = altEnd + 2;
    
    let srcEnd = srcStart;
    let parenCount = 1;
    while (srcEnd < str.length && parenCount > 0) {
      if (str[srcEnd] === '(') parenCount++;
      else if (str[srcEnd] === ')') parenCount--;
      if (parenCount > 0) srcEnd++;
    }
    
    if (parenCount !== 0) return null;
    
    const src = str.slice(srcStart, srcEnd);
    
    return {
      index: imageStart,
      length: srcEnd - imageStart + 1,
      type: 'image',
      content: [alt, src],
    };
  };

  const patterns = [
    { regex: /`([^`]+)`/g, type: 'code' },
    { regex: /\*\*([^*]+)\*\*/g, type: 'bold' },
    { regex: /\*([^*]+)\*/g, type: 'italic' },
    { regex: /\[([^\]]+)\]\(([^)]+)\)/g, type: 'link' },
  ];

  let hasMatches = true;
  while (hasMatches && remaining) {
    hasMatches = false;
    let earliestMatch: Match | null = null;

    const imageMatch = findImageMatch(remaining);
    if (imageMatch) {
      earliestMatch = imageMatch;
    }

    for (const { regex, type } of patterns) {
      regex.lastIndex = 0;
      const result = regex.exec(remaining);
      if (result && (!earliestMatch || result.index < earliestMatch.index)) {
        earliestMatch = {
          index: result.index,
          length: result[0].length,
          type,
          content: [result[1] || '', result[2] || ''],
        };
      }
    }

    if (earliestMatch) {
      hasMatches = true;

      if (earliestMatch.index > 0) {
        parts.push(remaining.slice(0, earliestMatch.index));
      }

      switch (earliestMatch.type) {
        case 'code':
          parts.push(
            <code
              key={key++}
              style={{
                background: '#f0f0f0',
                padding: '2px 6px',
                borderRadius: 4,
                fontSize: 13,
                fontFamily: 'Monaco, Menlo, monospace',
              }}
            >
              {earliestMatch.content[0]}
            </code>
          );
          break;
        case 'bold':
          parts.push(<strong key={key++}>{earliestMatch.content[0]}</strong>);
          break;
        case 'italic':
          parts.push(<em key={key++}>{earliestMatch.content[0]}</em>);
          break;
        case 'image':
          const imgSrc = earliestMatch.content[1];
          const imgAlt = earliestMatch.content[0] || '图片';
          const isBase64 = imgSrc.startsWith('data:image/');
          const isSafeUrl = imgSrc.startsWith('http://') || imgSrc.startsWith('https://') || isBase64 || imgSrc.startsWith('/');
          if (!isSafeUrl) break;
          parts.push(
            <img
              key={key++}
              src={imgSrc}
              alt={imgAlt}
              style={{
                maxWidth: '100%',
                maxHeight: isBase64 ? 400 : 300,
                borderRadius: 8,
                margin: '8px 0',
                display: 'block',
                boxShadow: isBase64 ? '0 2px 8px rgba(0,0,0,0.1)' : 'none',
              }}
            />
          );
          break;
        case 'link':
          parts.push(
            <a
              key={key++}
              href={earliestMatch.content[1]}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: '#1677FF' }}
            >
              {earliestMatch.content[0]}
            </a>
          );
          break;
      }

      remaining = remaining.slice(earliestMatch.index + earliestMatch.length);
    }
  }

  if (remaining) {
    parts.push(remaining);
  }

  const renderWithLineBreaks = (nodes: React.ReactNode[]): React.ReactNode => {
    const result: React.ReactNode[] = [];
    let currentKey = 0;

    nodes.forEach((node) => {
      if (typeof node === 'string') {
        const lines = node.split('\n');
        lines.forEach((line, lineIndex) => {
          if (lineIndex > 0) {
            result.push(<br key={`br-${currentKey++}`} />);
          }
          if (line) {
            result.push(line);
          }
        });
      } else {
        result.push(node);
      }
    });

    return result;
  };

  return renderWithLineBreaks(parts);
};

const cleanTextForTTS = (text: string): string => {
  return text
    .replace(/```[\s\S]*?```/g, '代码块')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/#{1,6}\s/g, '')
    .replace(/>\s/g, '')
    .replace(/\|/g, ' ')
    .replace(/[-*+]\s/g, '')
    .replace(/\d+\.\s/g, '')
    .replace(/\n+/g, '。')
    .replace(/\s+/g, ' ')
    .trim();
};

interface TTSConfig {
  voice: string;
  rate: number;
  pitch: number;
  volume: number;
}

interface MessageItemProps {
  msg: Message;
  showMetadata?: boolean;
  playingMessageId?: string | null;
  onPlayMessage?: (messageId: string, content: string) => void;
}

export const MessageItem: React.FC<MessageItemProps> = ({
  msg,
  showMetadata = true,
  playingMessageId,
  onPlayMessage,
}) => {
  const config = roleConfig[msg.role];
  const formattedTime = new Date(msg.timestamp).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(msg.content).then(() => {
      antdMessage.success('已复制到剪贴板');
    }).catch(() => {
      antdMessage.error('复制失败');
    });
  }, [msg.content]);

  const isPlaying = playingMessageId === msg.id;

  /**
   * 从消息内容中提取 chartData 和图片
   * 支持从 JSON 代码块或纯 JSON 中提取
   */
  const extractChartData = useCallback((content: string): { 
    chartData: ChartData | null; 
    images: Array<{ src: string; alt: string }>;
    cleanContent: string 
  } => {
    const images: Array<{ src: string; alt: string }> = [];
    let cleanContent = content;

    // 尝试从 JSON 代码块中提取
    const jsonBlockMatch = content.match(/```json\s*([\s\S]*?)```/);
    if (jsonBlockMatch) {
      try {
        const parsed = JSON.parse(jsonBlockMatch[1].trim());
        
        // 提取 chartData
        if (parsed.chartData) {
          cleanContent = content.replace(jsonBlockMatch[0], '').trim();
          return { chartData: parsed.chartData, images: [], cleanContent };
        }
        
        // 提取图片字段（如 chartImage, image, graph 等）
        const imageFields = Object.keys(parsed).filter(
          key => key.toLowerCase().includes('image') || 
                 key.toLowerCase().includes('chart') ||
                 key.toLowerCase().includes('graph') ||
                 key.toLowerCase().includes('picture') ||
                 key.toLowerCase().includes('photo')
        );
        
        for (const field of imageFields) {
          const imageData = parsed[field];
          if (imageData && typeof imageData === 'string' && 
              (imageData.startsWith('data:image') || imageData.length > 100)) {
            images.push({
              src: imageData.startsWith('data:image') ? imageData : `data:image/png;base64,${imageData}`,
              alt: field,
            });
          }
        }
        
        // 如果有图片，移除 JSON 代码块，保留其他字段
        if (images.length > 0) {
          const otherFields = Object.entries(parsed)
            .filter(([key]) => !imageFields.includes(key))
            .map(([key, value]) => `${key}: ${typeof value === 'string' ? value : JSON.stringify(value)}`)
            .join('\n');
          
          cleanContent = otherFields ? `${otherFields}\n\n${content.replace(jsonBlockMatch[0], '').trim()}` : content.replace(jsonBlockMatch[0], '').trim();
          return { chartData: null, images, cleanContent };
        }
      } catch {
        // JSON 解析失败，继续尝试其他方式
      }
    }

    // 尝试从消息元数据中提取
    if (msg.metadata?.chartData) {
      return { chartData: msg.metadata.chartData as ChartData, images: [], cleanContent };
    }

    // 检查是否是纯 JSON 内容（工具执行结果）
    if (content.trim().startsWith('{') && content.trim().endsWith('}')) {
      try {
        const parsed = JSON.parse(content.trim());
        
        // 提取图片字段
        const imageFields = Object.keys(parsed).filter(
          key => key.toLowerCase().includes('image') || 
                 key.toLowerCase().includes('chart') ||
                 key.toLowerCase().includes('graph') ||
                 key.toLowerCase().includes('picture') ||
                 key.toLowerCase().includes('photo')
        );
        
        for (const field of imageFields) {
          const imageData = parsed[field];
          if (imageData && typeof imageData === 'string' && 
              (imageData.startsWith('data:image') || imageData.length > 100)) {
            images.push({
              src: imageData.startsWith('data:image') ? imageData : `data:image/png;base64,${imageData}`,
              alt: field,
            });
          }
        }
        
        // 如果有图片，构建新的内容
        if (images.length > 0) {
          const otherFields = Object.entries(parsed)
            .filter(([key]) => !imageFields.includes(key))
            .map(([key, value]) => `**${key}**: ${typeof value === 'string' ? value : JSON.stringify(value)}`)
            .join('\n');
          
          return { chartData: null, images, cleanContent: otherFields || '' };
        }
      } catch {
        // 不是有效的 JSON
      }
    }

    return { chartData: null, images: [], cleanContent };
  }, [msg.metadata]);

  const { chartData, images, cleanContent: finalContent } = extractChartData(msg.content);

  return (
    <Card
      size="small"
      style={{
        marginBottom: 12,
        borderLeft: `3px solid ${config.color}`,
      }}
      styles={{
        body: { padding: '12px 16px' },
      }}
    >
      <Space direction="vertical" style={{ width: '100%' }} size="small">
        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space>
            <Tag color={config.color} icon={config.icon}>
              {config.label}
            </Tag>
            {msg.metadata?.model && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                {msg.metadata.model}
              </Text>
            )}
          </Space>
          <Space size="small">
            <Tooltip title={new Date(msg.timestamp).toLocaleString('zh-CN')}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {formattedTime}
              </Text>
            </Tooltip>
          </Space>
        </Space>

        <div style={{ lineHeight: 1.6, overflowX: 'auto' }}>
          {renderMarkdown(finalContent)}
        </div>

        {/* 渲染提取的图片 */}
        {images.length > 0 && (
          <div style={{ marginTop: 8 }}>
            {images.filter((img) => img.src.startsWith('http://') || img.src.startsWith('https://') || img.src.startsWith('data:image/') || img.src.startsWith('/')).map((img, index) => (
              <img
                key={index}
                src={img.src}
                alt={img.alt}
                style={{
                  maxWidth: '100%',
                  maxHeight: 400,
                  borderRadius: 8,
                  marginBottom: index < images.length - 1 ? 8 : 0,
                  display: 'block',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                }}
              />
            ))}
          </div>
        )}

        {chartData && (
          <div style={{ marginTop: 8 }}>
            <ChartRenderer chartData={chartData} />
          </div>
        )}

        <Space style={{ justifyContent: 'flex-end', width: '100%' }}>
          {msg.role === 'agent' && (
            <>
              <Tooltip title={isPlaying ? '停止播放' : '播放语音'}>
                <Button
                  type="text"
                  size="small"
                  icon={isPlaying ? <PauseOutlined /> : <SoundOutlined />}
                  onClick={() => onPlayMessage?.(msg.id, msg.content)}
                  style={{ color: isPlaying ? '#1677FF' : '#666' }}
                />
              </Tooltip>
            </>
          )}
          <Tooltip title="复制内容">
            <Button
              type="text"
              size="small"
              icon={<CopyOutlined />}
              onClick={handleCopy}
              style={{ color: '#666' }}
            />
          </Tooltip>
        </Space>

        {showMetadata && msg.metadata && (
          <Space size="small">
            {msg.metadata.tokens && (
              <Text type="secondary" style={{ fontSize: 11 }}>
                Tokens: {msg.metadata.tokens}
              </Text>
            )}
            {msg.metadata.latency && (
              <Text type="secondary" style={{ fontSize: 11 }}>
                耗时: {msg.metadata.latency}ms
              </Text>
            )}
          </Space>
        )}
      </Space>
    </Card>
  );
};

interface TTSSettingsProps {
  config: TTSConfig;
  onChange: (config: TTSConfig) => void;
  availableVoices: SpeechSynthesisVoice[];
}

export const TTSSettings: React.FC<TTSSettingsProps> = ({ config, onChange, availableVoices }) => {
  return (
    <div style={{ width: 280, padding: '8px 0' }}>
      <div style={{ marginBottom: 16 }}>
        <Text strong style={{ display: 'block', marginBottom: 8 }}>语音设置</Text>
        <select
          value={config.voice}
          onChange={(e) => onChange({ ...config, voice: e.target.value })}
          style={{ width: '100%', padding: '4px 8px', borderRadius: 4, border: '1px solid #d9d9d9' }}
        >
          <option value="">默认语音</option>
          {availableVoices.map((voice) => (
            <option key={voice.name} value={voice.name}>
              {voice.name} ({voice.lang})
            </option>
          ))}
        </select>
      </div>
      <div style={{ marginBottom: 12 }}>
        <Text style={{ display: 'block', marginBottom: 4 }}>语速: {config.rate.toFixed(1)}</Text>
        <Slider
          min={0.5}
          max={2}
          step={0.1}
          value={config.rate}
          onChange={(value) => onChange({ ...config, rate: value })}
        />
      </div>
      <div style={{ marginBottom: 12 }}>
        <Text style={{ display: 'block', marginBottom: 4 }}>音调: {config.pitch.toFixed(1)}</Text>
        <Slider
          min={0.5}
          max={2}
          step={0.1}
          value={config.pitch}
          onChange={(value) => onChange({ ...config, pitch: value })}
        />
      </div>
      <div>
        <Text style={{ display: 'block', marginBottom: 4 }}>音量: {config.volume.toFixed(1)}</Text>
        <Slider
          min={0}
          max={1}
          step={0.1}
          value={config.volume}
          onChange={(value) => onChange({ ...config, volume: value })}
        />
      </div>
    </div>
  );
};

export const useTTS = () => {
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [ttsConfig, setTtsConfig] = useState<TTSConfig>({
    voice: '',
    rate: 1,
    pitch: 1,
    volume: 1,
  });

  useEffect(() => {
    const loadVoices = () => {
      if (window.speechSynthesis) {
        const voices = window.speechSynthesis.getVoices();
        setAvailableVoices(voices);
        
        const chineseVoice = voices.find(v => v.lang.includes('zh'));
        if (chineseVoice) {
          setTtsConfig(prev => ({ ...prev, voice: chineseVoice.name }));
        }
      }
    };

    loadVoices();
    
    if (window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }

    return () => {
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const playMessage = useCallback((messageId: string, content: string) => {
    if (!window.speechSynthesis) {
      antdMessage.error('浏览器不支持语音合成');
      return;
    }

    if (playingMessageId === messageId) {
      window.speechSynthesis.cancel();
      setPlayingMessageId(null);
      return;
    }

    window.speechSynthesis.cancel();

    const cleanedContent = cleanTextForTTS(content);
    if (!cleanedContent) return;

    const utterance = new SpeechSynthesisUtterance(cleanedContent);
    utterance.rate = ttsConfig.rate;
    utterance.pitch = ttsConfig.pitch;
    utterance.volume = ttsConfig.volume;

    if (ttsConfig.voice) {
      const voice = availableVoices.find(v => v.name === ttsConfig.voice);
      if (voice) {
        utterance.voice = voice;
      }
    }

    utterance.onend = () => {
      setPlayingMessageId(null);
    };

    utterance.onerror = () => {
      setPlayingMessageId(null);
    };

    window.speechSynthesis.speak(utterance);
    setPlayingMessageId(messageId);
  }, [playingMessageId, ttsConfig, availableVoices]);

  const stopPlaying = useCallback(() => {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
      setPlayingMessageId(null);
    }
  }, []);

  return {
    availableVoices,
    ttsConfig,
    setTtsConfig,
    playingMessageId,
    playMessage,
    stopPlaying,
  };
};

export default MessageItem;
