/**
 * JSON 编辑器组件
 * 用于编辑 JSON Schema 和配置
 */
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Input, message, Typography } from 'antd';

const { TextArea } = Input;
const { Text } = Typography;

interface JsonEditorProps {
  value?: Record<string, unknown> | null;
  onChange?: (value: Record<string, unknown> | null) => void;
  placeholder?: string;
  height?: number;
  disabled?: boolean;
  label?: string;
}

export const JsonEditor: React.FC<JsonEditorProps> = ({
  value,
  onChange,
  placeholder = '{\n  \n}',
  height = 200,
  disabled = false,
  label,
}) => {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const isInternalChange = useRef(false);
  const prevValueRef = useRef<string>('');

  useEffect(() => {
    if (isInternalChange.current) {
      isInternalChange.current = false;
      return;
    }
    
    const valueStr = value ? JSON.stringify(value, null, 2) : '';
    
    if (valueStr !== prevValueRef.current) {
      prevValueRef.current = valueStr;
      setText(valueStr);
      setError(null);
    }
  }, [value]);

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const newText = e.target.value;
      setText(newText);
      isInternalChange.current = true;
      prevValueRef.current = newText;

      if (!newText.trim()) {
        setError(null);
        onChange?.(null);
        return;
      }

      try {
        const parsed = JSON.parse(newText);
        setError(null);
        onChange?.(parsed);
      } catch {
        setError('JSON 格式错误');
      }
    },
    [onChange]
  );

  const handleFormat = useCallback(() => {
    try {
      const parsed = JSON.parse(text);
      const formatted = JSON.stringify(parsed, null, 2);
      setText(formatted);
      setError(null);
      isInternalChange.current = true;
      prevValueRef.current = formatted;
      onChange?.(parsed);
      message.success('格式化成功');
    } catch {
      message.error('JSON 格式错误，无法格式化');
    }
  }, [text, onChange]);

  return (
    <div>
      {label && (
        <div style={{ marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text strong>{label}</Text>
          <Text
            style={{ cursor: 'pointer', color: '#1677FF', fontSize: 12 }}
            onClick={handleFormat}
          >
            格式化
          </Text>
        </div>
      )}
      <TextArea
        value={text}
        onChange={handleChange}
        placeholder={placeholder}
        disabled={disabled}
        rows={Math.max(6, Math.floor(height / 21))}
        style={{
          fontFamily: 'Monaco, Menlo, "Ubuntu Mono", monospace',
          fontSize: 13,
          lineHeight: 1.5,
          borderColor: error ? '#ff4d4f' : undefined,
        }}
      />
      {error && (
        <Text type="danger" style={{ fontSize: 12, marginTop: 4, display: 'block' }}>
          {error}
        </Text>
      )}
    </div>
  );
};

export default JsonEditor;
