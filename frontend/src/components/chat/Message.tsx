/**
 * Message 组件
 * 消息展示组件，支持用户/Agent/系统/错误消息
 * 支持 Markdown 渲染（表格、代码块、列表等）
 * 支持复制和语音播放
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
import type { Message, MessageRole } from '../../types';

const { Text } = Typography;

const roleConfig: Record<MessageRole, { icon: React.ReactNode; color: string; label: string }> = {
  user: { icon: <UserOutlined />, color: '#1677FF', label: '用户' },
  agent: { icon: <RobotOutlined />, color: '#52C41A', label: 'Agent' },
  system: { icon: <InfoCircleOutlined />, color: '#FAAD14', label: '系统' },
  error: { icon: <CloseCircleOutlined />, color: '#FF4D4F', label: '错误' },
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

  const patterns = [
    { regex: /`([^`]+)`/g, type: 'code' },
    { regex: /\*\*([^*]+)\*\*/g, type: 'bold' },
    { regex: /\*([^*]+)\*/g, type: 'italic' },
    { regex: /\[([^\]]+)\]\(([^)]+)\)/g, type: 'link' },
  ];

  interface Match {
    index: number;
    length: number;
    type: string;
    content: string[];
  }

  let hasMatches = true;
  while (hasMatches && remaining) {
    hasMatches = false;
    let earliestMatch: Match | null = null;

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
          {renderMarkdown(msg.content)}
        </div>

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
