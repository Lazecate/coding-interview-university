/**
 * InputBox 组件
 * 用户输入框，支持快捷键发送和文件上传
 */
import React, { useState, useCallback } from 'react';
import { Input, Button, Space, Typography, Upload, message, Image } from 'antd';
import { SendOutlined, ClearOutlined, UploadOutlined, FileOutlined, DeleteOutlined, PictureOutlined } from '@ant-design/icons';
import type { UploadFile } from 'antd/es/upload/interface';

const { TextArea } = Input;
const { Text } = Typography;

interface FileUploadConfig {
  enabled: boolean;
  accept?: string;
  maxSize?: number;
  multiple?: boolean;
}

interface InputBoxProps {
  onSend: (content: string, files?: UploadFile[]) => void;
  onClear?: () => void;
  placeholder?: string;
  maxLength?: number;
  disabled?: boolean;
  loading?: boolean;
  showCount?: boolean;
  fileUpload?: FileUploadConfig;
  className?: string;
}

export const InputBox: React.FC<InputBoxProps> = ({
  onSend,
  onClear,
  placeholder = '输入消息... (Enter 发送, Shift+Enter 换行)',
  maxLength = 10000,
  disabled = false,
  loading = false,
  showCount = true,
  fileUpload,
  className,
}) => {
  const [content, setContent] = useState('');
  const [files, setFiles] = useState<UploadFile[]>([]);

  const handleSend = useCallback(() => {
    const trimmedContent = content.trim();
    if ((trimmedContent || files.length > 0) && !disabled && !loading) {
      onSend(trimmedContent, files.length > 0 ? files : undefined);
      setContent('');
      setFiles([]);
    }
  }, [content, files, disabled, loading, onSend]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  const handleChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setContent(e.target.value);
  }, []);

  const handleClear = useCallback(() => {
    setContent('');
    setFiles([]);
    onClear?.();
  }, [onClear]);

  const handleFileChange = useCallback((info: { fileList: UploadFile[] }) => {
    const newFiles = info.fileList.slice(0, fileUpload?.multiple ? 10 : 1);
    
    const validFiles = newFiles.filter(file => {
      if (fileUpload?.maxSize && file.size && file.size > fileUpload.maxSize * 1024 * 1024) {
        message.error(`文件 ${file.name} 超过最大限制 ${fileUpload.maxSize}MB`);
        return false;
      }
      return true;
    });
    
    setFiles(validFiles);
  }, [fileUpload]);

  const handleRemoveFile = useCallback((file: UploadFile) => {
    setFiles(prev => prev.filter(f => f.uid !== file.uid));
  }, []);

  const getFileIcon = (file: UploadFile) => {
    const type = file.type || '';
    if (type.startsWith('image/')) {
      return <PictureOutlined style={{ color: '#1677FF' }} />;
    }
    return <FileOutlined style={{ color: '#666' }} />;
  };

  const isImageFile = (file: UploadFile) => {
    return file.type?.startsWith('image/');
  };

  return (
    <div className={className} style={{ padding: '16px' }}>
      {fileUpload?.enabled && files.length > 0 && (
        <div style={{
          marginBottom: 12,
          padding: 12,
          background: '#fafafa',
          borderRadius: 8,
          border: '1px solid #f0f0f0',
        }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {files.map(file => (
              <div
                key={file.uid}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '4px 8px',
                  background: '#fff',
                  borderRadius: 6,
                  border: '1px solid #d9d9d9',
                }}
              >
                {isImageFile(file) && file.thumbUrl ? (
                  <Image
                    src={file.thumbUrl}
                    alt={file.name}
                    width={32}
                    height={32}
                    style={{ borderRadius: 4, objectFit: 'cover' }}
                    preview={false}
                  />
                ) : (
                  getFileIcon(file)
                )}
                <Text style={{ maxWidth: 150 }} ellipsis title={file.name}>
                  {file.name}
                </Text>
                <Button
                  type="text"
                  size="small"
                  icon={<DeleteOutlined />}
                  onClick={() => handleRemoveFile(file)}
                  danger
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <TextArea
        value={content}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={disabled}
        showCount={showCount}
        autoSize={{ minRows: 2, maxRows: 6 }}
        style={{ resize: 'none' }}
      />
      
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: 8,
        }}
      >
        <Space>
          {fileUpload?.enabled && (
            <Upload
              accept={fileUpload.accept}
              beforeUpload={() => false}
              fileList={files}
              onChange={handleFileChange}
              multiple={fileUpload.multiple}
              showUploadList={false}
            >
              <Button icon={<UploadOutlined />} disabled={disabled}>
                上传文件
              </Button>
            </Upload>
          )}
          <Text type="secondary" style={{ fontSize: 12 }}>
            Enter 发送 / Shift+Enter 换行
          </Text>
        </Space>
        <Space>
          {onClear && (
            <Button icon={<ClearOutlined />} onClick={handleClear} disabled={disabled}>
              清空
            </Button>
          )}
          <Button
            type="primary"
            icon={<SendOutlined />}
            onClick={handleSend}
            loading={loading}
            disabled={disabled || (!content.trim() && files.length === 0)}
          >
            发送
          </Button>
        </Space>
      </div>
    </div>
  );
};

export default InputBox;
