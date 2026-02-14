/**
 * 文件选择器组件
 * 支持文件上传和文件系统浏览
 */
import React, { useState } from 'react';
import { Modal, Upload, Button, List, Space, Typography, Input, Tabs, message } from 'antd';
import { UploadOutlined, FolderOutlined, FileOutlined, ReloadOutlined, HomeOutlined } from '@ant-design/icons';
import type { UploadFile } from 'antd/es/upload/interface';
import httpClient from '../../api/client';

const { Text } = Typography;

interface FileInfo {
  id: string;
  filename: string;
  path: string;
  size: number;
  isDirectory: boolean;
  modifiedAt: string;
  mimeType?: string;
}

interface FileSelectorProps {
  open: boolean;
  onClose: () => void;
  onSelect: (files: FileInfo[]) => void;
  multiple?: boolean;
  accept?: string;
}

export const FileSelector: React.FC<FileSelectorProps> = ({
  open,
  onClose,
  onSelect,
  multiple = false,
  accept,
}) => {
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [browsePath, setBrowsePath] = useState('/');
  const [browsedFiles, setBrowsedFiles] = useState<FileInfo[]>([]);
  const [parentPath, setParentPath] = useState<string | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<FileInfo[]>([]);
  const [loading, setLoading] = useState(false);

  const browseDirectory = async (path: string) => {
    setLoading(true);
    try {
      const response = await httpClient.get<{ files: FileInfo[]; currentPath: string; parentPath: string | null }>(
        `/api/files/browse?path=${encodeURIComponent(path)}`
      );
      setBrowsedFiles(response.data.files || []);
      setBrowsePath(response.data.currentPath);
      setParentPath(response.data.parentPath);
    } catch (error) {
      message.error('无法浏览目录');
    } finally {
      setLoading(false);
    }
  };

  const handleTabChange = (key: string) => {
    if (key === 'browse') {
      browseDirectory(browsePath);
    }
  };

  const handleFileClick = (file: FileInfo) => {
    if (file.isDirectory) {
      browseDirectory(file.path);
    } else {
      if (multiple) {
        setSelectedFiles(prev => {
          const exists = prev.find(f => f.path === file.path);
          if (exists) {
            return prev.filter(f => f.path !== file.path);
          }
          return [...prev, file];
        });
      } else {
        setSelectedFiles([file]);
      }
    }
  };

  const handleUpload = async () => {
    if (fileList.length === 0) return;

    const formData = new FormData();
    fileList.forEach(file => {
      if (file.originFileObj) {
        formData.append('files', file.originFileObj);
      }
    });

    setLoading(true);
    try {
      const response = await httpClient.post<{ files: FileInfo[] }>('/api/files/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      onSelect(response.data.files);
      setFileList([]);
      onClose();
    } catch (error) {
      message.error('上传失败');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmSelection = () => {
    onSelect(selectedFiles);
    setSelectedFiles([]);
    onClose();
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const tabItems = [
    {
      key: 'upload',
      label: '上传文件',
      children: (
        <div style={{ padding: '16px 0' }}>
          <Upload.Dragger
            fileList={fileList}
            onChange={({ fileList }) => setFileList(fileList)}
            beforeUpload={() => false}
            multiple={multiple}
            accept={accept}
          >
            <p className="ant-upload-drag-icon">
              <UploadOutlined />
            </p>
            <p className="ant-upload-text">点击或拖拽文件到此区域上传</p>
            <p className="ant-upload-hint">支持单个或批量上传</p>
          </Upload.Dragger>
          <div style={{ marginTop: 16, textAlign: 'right' }}>
            <Button type="primary" onClick={handleUpload} loading={loading} disabled={fileList.length === 0}>
              确认上传
            </Button>
          </div>
        </div>
      ),
    },
    {
      key: 'browse',
      label: '浏览文件',
      children: (
        <div style={{ padding: '16px 0' }}>
          <Space style={{ marginBottom: 16, width: '100%' }} direction="vertical">
            <Space>
              <Button icon={<HomeOutlined />} onClick={() => browseDirectory('/')} />
              <Button icon={<ReloadOutlined />} onClick={() => browseDirectory(browsePath)} />
              {parentPath && (
                <Button onClick={() => browseDirectory(parentPath)}>上一级</Button>
              )}
            </Space>
            <Input 
              value={browsePath} 
              onChange={(e) => setBrowsePath(e.target.value)}
              onPressEnter={() => browseDirectory(browsePath)}
              placeholder="输入路径"
            />
          </Space>
          
          <List
            loading={loading}
            dataSource={browsedFiles}
            style={{ maxHeight: 300, overflow: 'auto' }}
            renderItem={(file) => (
              <List.Item
                onClick={() => handleFileClick(file)}
                style={{
                  cursor: 'pointer',
                  background: selectedFiles.find(f => f.path === file.path) ? '#e6f4ff' : undefined,
                }}
              >
                <List.Item.Meta
                  avatar={file.isDirectory ? <FolderOutlined /> : <FileOutlined />}
                  title={file.filename}
                  description={
                    <Space split={<Text type="secondary">|</Text>}>
                      <Text type="secondary">{formatSize(file.size)}</Text>
                      <Text type="secondary" style={{ fontSize: 12 }}>{file.path}</Text>
                    </Space>
                  }
                />
              </List.Item>
            )}
          />
          
          {selectedFiles.length > 0 && (
            <div style={{ marginTop: 16, textAlign: 'right' }}>
              <Text>已选择 {selectedFiles.length} 个文件</Text>
              <Button type="primary" style={{ marginLeft: 8 }} onClick={handleConfirmSelection}>
                确认选择
              </Button>
            </div>
          )}
        </div>
      ),
    },
  ];

  return (
    <Modal
      title="选择文件"
      open={open}
      onCancel={onClose}
      footer={null}
      width={600}
    >
      <Tabs items={tabItems} onChange={handleTabChange} />
    </Modal>
  );
};

export default FileSelector;
