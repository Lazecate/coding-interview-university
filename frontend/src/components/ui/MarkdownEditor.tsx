/**
 * Markdown 编辑器组件
 * 用于编辑系统提示词等 Markdown 内容
 */
import React, { useState, useEffect, useCallback } from 'react';
import { Input, Typography, Tabs } from 'antd';
import ReactMarkdown from 'react-markdown';

const { TextArea } = Input;
const { Text } = Typography;

interface MarkdownEditorProps {
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  height?: number;
  disabled?: boolean;
  label?: string;
}

export const MarkdownEditor: React.FC<MarkdownEditorProps> = ({
  value = '',
  onChange,
  placeholder = '输入 Markdown 内容...',
  height = 200,
  disabled = false,
  label,
}) => {
  const [text, setText] = useState(value);
  const [activeTab, setActiveTab] = useState<'edit' | 'preview'>('edit');

  useEffect(() => {
    setText(value);
  }, [value]);

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const newText = e.target.value;
      setText(newText);
      onChange?.(newText);
    },
    [onChange]
  );

  const items = [
    {
      key: 'edit',
      label: '编辑',
      children: (
        <TextArea
          value={text}
          onChange={handleChange}
          placeholder={placeholder}
          style={{
            height,
            fontFamily: 'Monaco, Menlo, "Ubuntu Mono", monospace',
            fontSize: 13,
            lineHeight: 1.5,
          }}
          disabled={disabled}
        />
      ),
    },
    {
      key: 'preview',
      label: '预览',
      children: (
        <div
          style={{
            height,
            overflow: 'auto',
            padding: 16,
            border: '1px solid #d9d9d9',
            borderRadius: 6,
            backgroundColor: '#fafafa',
          }}
        >
          {text ? (
            <ReactMarkdown>{text}</ReactMarkdown>
          ) : (
            <Text type="secondary">暂无内容</Text>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      {label && (
        <Text strong style={{ marginBottom: 8, display: 'block' }}>
          {label}
        </Text>
      )}
      <Tabs
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key as 'edit' | 'preview')}
        items={items}
        size="small"
      />
    </div>
  );
};

export default MarkdownEditor;
