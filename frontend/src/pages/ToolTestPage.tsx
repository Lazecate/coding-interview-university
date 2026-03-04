/**
 * Tool Test Page
 * 工具测试页面 - 根据入参定义生成输入UI，执行工具并显示结果
 * 支持文件上传自动转换为 base64 或文件路径
 */
import React, { useState, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card,
  Form,
  Input,
  Select,
  InputNumber,
  Switch,
  Button,
  Space,
  Typography,
  Spin,
  Alert,
  Divider,
  message,
  Result,
  Upload,
  Tooltip,
} from 'antd';
import {
  ArrowLeftOutlined,
  PlayCircleOutlined,
  ToolOutlined,
  InfoCircleOutlined,
  UploadOutlined,
  FileOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation } from '@tanstack/react-query';
import { toolApi } from '../api';
import httpClient from '../api/client';

const { Title, Text } = Typography;
const { TextArea } = Input;

interface UploadedFileInfo {
  name: string;
  size: number;
  type: string;
  base64?: string;
  path?: string;
}

/**
 * 检测字段是否为文件类型
 * @param fieldName - 字段名
 * @param prop - 字段属性
 * @returns 是否为文件类型字段
 */
function isFileField(fieldName: string, prop: any): boolean {
  const name = fieldName.toLowerCase();
  
  // 通过字段名判断
  const fileNamePatterns = [
    'file', 'filecontent', 'content', 'data',
    'base64', 'document', 'attachment', 'upload',
    'image', 'picture', 'photo', 'pdf', 'excel',
  ];
  
  if (fileNamePatterns.some(pattern => name.includes(pattern))) {
    // 排除明显的非文件字段
    if (name.includes('name') && !name.includes('content') && !name.includes('data')) {
      return false;
    }
    if (name.includes('path') || name.includes('url')) {
      return false;
    }
    return true;
  }
  
  // 通过描述判断
  const description = (prop.description || '').toLowerCase();
  if (description.includes('base64') || description.includes('文件') || 
      description.includes('上传') || description.includes('图片') ||
      description.includes('pdf') || description.includes('excel')) {
    return true;
  }
  
  // 通过 format 判断
  if (prop.format === 'byte' || prop.format === 'binary') {
    return true;
  }
  
  return false;
}

/**
 * 检测字段是否为文件路径类型
 * @param fieldName - 字段名
 * @returns 是否为文件路径字段
 */
function isFilePathField(fieldName: string): boolean {
  const name = fieldName.toLowerCase();
  return name === 'filepath' || name === 'file_path' || 
         name === 'path' || name.endsWith('path');
}

/**
 * 检测字段是否为文件名字段
 * @param fieldName - 字段名
 * @returns 是否为文件名字段
 */
function isFileNameField(fieldName: string): boolean {
  const name = fieldName.toLowerCase();
  return name === 'filename' || name === 'file_name' || 
         name === 'name' || name.endsWith('name');
}

export const ToolTestPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploadedFiles, setUploadedFiles] = useState<Map<string, UploadedFileInfo>>(new Map());

  const { data: tool, isLoading } = useQuery({
    queryKey: ['tool', id],
    queryFn: async () => {
      const response = await toolApi.get(id!);
      return response.data;
    },
    enabled: !!id,
  });

  const executeMutation = useMutation({
    mutationFn: async (input: Record<string, any>) => {
      const response = await httpClient.post(`/api/tools/${id}/execute`, { input });
      return response.data;
    },
    onSuccess: (data) => {
      setResult(data);
      setError(null);
      message.success('执行成功');
    },
    onError: (err: any) => {
      setError(err.response?.data?.error || err.message || '执行失败');
      setResult(null);
    },
  });

  const inputSchema = useMemo(() => {
    const config = tool?.config as any;
    return config?.inputSchema || {};
  }, [tool]);

  const fileInputConfig = useMemo(() => {
    const config = tool?.config as any;
    return config?.fileInput || {};
  }, [tool]);

  /**
   * 分析输入参数，识别文件类型字段
   */
  const fileFieldsAnalysis = useMemo(() => {
    const properties = inputSchema.properties || {};
    const result: {
      fileContentFields: string[];
      filePathField: string | null;
      fileNameField: string | null;
      hasFileInput: boolean;
    } = {
      fileContentFields: [],
      filePathField: null,
      fileNameField: null,
      hasFileInput: false,
    };

    for (const [key, prop] of Object.entries(properties)) {
      if (isFileField(key, prop)) {
        result.fileContentFields.push(key);
        result.hasFileInput = true;
      }
      if (isFilePathField(key)) {
        result.filePathField = key;
        result.hasFileInput = true;
      }
      if (isFileNameField(key)) {
        result.fileNameField = key;
      }
    }

    return result;
  }, [inputSchema]);

  /**
   * 处理文件上传
   */
  const handleFileUpload = useCallback(async (file: File, targetField?: string) => {
    // 确定目标字段
    let contentField = targetField;
    if (!contentField) {
      // 优先使用第一个文件内容字段
      contentField = fileFieldsAnalysis.fileContentFields[0];
    }
    
    if (!contentField && !fileFieldsAnalysis.filePathField) {
      message.error('未找到文件输入字段');
      return;
    }

    try {
      // 读取文件为 base64
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = reader.result as string;
          // 提取 base64 数据部分
          const base64Data = result.split(',')[1];
          resolve(base64Data);
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      // 更新上传文件状态
      const fileInfo: UploadedFileInfo = {
        name: file.name,
        size: file.size,
        type: file.type || 'application/octet-stream',
        base64: base64,
      };
      
      setUploadedFiles(prev => new Map(prev).set(contentField || 'file', fileInfo));

      // 填充表单字段
      if (contentField) {
        form.setFieldValue(contentField, base64);
      }
      if (fileFieldsAnalysis.fileNameField) {
        form.setFieldValue(fileFieldsAnalysis.fileNameField, file.name);
      }
      if (fileFieldsAnalysis.filePathField) {
        // filePath 字段填充文件名（用于判断文件类型）
        form.setFieldValue(fileFieldsAnalysis.filePathField, file.name);
      }

      message.success(`文件上传成功: ${file.name} (${(file.size / 1024).toFixed(2)} KB)`);
    } catch (err: any) {
      message.error(`文件读取失败: ${err.message}`);
    }
  }, [inputSchema, fileFieldsAnalysis, form]);

  /**
   * 删除已上传的文件
   */
  const handleRemoveFile = useCallback((field: string) => {
    setUploadedFiles(prev => {
      const newMap = new Map(prev);
      newMap.delete(field);
      return newMap;
    });
    form.setFieldValue(field, undefined);
    if (fileFieldsAnalysis.fileNameField) {
      form.setFieldValue(fileFieldsAnalysis.fileNameField, undefined);
    }
  }, [form, fileFieldsAnalysis.fileNameField]);

  const renderFormItem = (name: string, prop: any) => {
    let type = prop.type || 'string';
    if (Array.isArray(type)) {
      type = type.find((t: string) => ['array', 'object'].includes(t)) || type[0] || 'string';
    }
    const description = prop.description || '';
    const enumValues = prop.enum || [];
    
    // 文件内容字段
    if (fileFieldsAnalysis.fileContentFields.includes(name)) {
      const uploadedFile = uploadedFiles.get(name);
      return (
        <Space direction="vertical" style={{ width: '100%' }}>
          <TextArea 
            rows={4} 
            placeholder={`上传文件后自动填充 base64 内容，或手动输入 ${description || name}`}
            style={{ fontFamily: 'monospace', fontSize: 12 }}
          />
          {uploadedFile && (
            <Alert
              type="success"
              message={
                <Space>
                  <FileOutlined />
                  <Text>{uploadedFile.name}</Text>
                  <Text type="secondary">({(uploadedFile.size / 1024).toFixed(2)} KB)</Text>
                  <Button 
                    size="small" 
                    danger 
                    icon={<DeleteOutlined />}
                    onClick={() => handleRemoveFile(name)}
                  >
                    删除
                  </Button>
                </Space>
              }
              style={{ marginTop: 8 }}
            />
          )}
        </Space>
      );
    }

    // 文件路径字段
    if (name === fileFieldsAnalysis.filePathField) {
      const uploadedFile = uploadedFiles.get(name) || uploadedFiles.get(fileFieldsAnalysis.fileContentFields[0]);
      return (
        <Space direction="vertical" style={{ width: '100%' }}>
          <Input 
            placeholder={description || name}
            style={{ fontFamily: 'monospace' }}
          />
          {uploadedFile && (
            <Alert
              type="success"
              message={
                <Space>
                  <FileOutlined />
                  <Text>{uploadedFile.name}</Text>
                </Space>
              }
            />
          )}
        </Space>
      );
    }

    // 文件名字段（只读）
    if (name === fileFieldsAnalysis.fileNameField) {
      return (
        <Input 
          placeholder={description || '文件名（上传后自动填充）'}
          readOnly
        />
      );
    }

    switch (type) {
      case 'string':
        if (enumValues.length > 0) {
          return (
            <Select placeholder={`请选择${description || name}`}>
              {enumValues.map((v: string) => (
                <Select.Option key={v} value={v}>{v}</Select.Option>
              ))}
            </Select>
          );
        }
        if (description.length > 50 || name.includes('content') || name.includes('text')) {
          return <TextArea rows={4} placeholder={`请输入${description || name}`} />;
        }
        return <Input placeholder={`请输入${description || name}`} />;

      case 'number':
      case 'integer':
        return (
          <InputNumber
            style={{ width: '100%' }}
            placeholder={`请输入${description || name}`}
            min={prop.minimum}
            max={prop.maximum}
            step={type === 'integer' ? 1 : 0.1}
          />
        );

      case 'boolean':
        return <Switch checkedChildren="是" unCheckedChildren="否" />;

      case 'array':
        return (
          <TextArea
            rows={3}
            placeholder="请输入 JSON 数组，如: [1, 2, 3]"
          />
        );

      case 'object':
        return (
          <TextArea
            rows={4}
            placeholder="请输入 JSON 对象，如: { &quot;key&quot;: &quot;value&quot; }"
          />
        );

      default:
        return <Input placeholder={`请输入${description || name}`} />;
    }
  };

  const handleExecute = async () => {
    try {
      const values = await form.validateFields();
      
      const processedValues: Record<string, any> = {};
      const properties = inputSchema.properties || {};
      
      for (const [key, value] of Object.entries(values)) {
        const prop = properties[key] || {};
        const propType = prop.type;
        const isComplexType = propType === 'array' || propType === 'object' || 
          (Array.isArray(propType) && propType.some((t: string) => ['array', 'object'].includes(t)));
        
        if (isComplexType && typeof value === 'string') {
          try {
            processedValues[key] = JSON.parse(value);
          } catch {
            processedValues[key] = value;
          }
        } else {
          processedValues[key] = value;
        }
      }

      executeMutation.mutate(processedValues);
    } catch (err) {
      message.error('请填写必填参数');
    }
  };

  const handleReset = () => {
    form.resetFields();
    setResult(null);
    setError(null);
    setUploadedFiles(new Map());
  };

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
        <Spin size="large" />
      </div>
    );
  }

  if (!tool) {
    return (
      <div style={{ padding: 24 }}>
        <Result
          status="404"
          title="工具不存在"
          subTitle="未找到该工具"
          extra={<Button type="primary" onClick={() => navigate('/tools')}>返回工具列表</Button>}
        />
      </div>
    );
  }

  const properties = inputSchema.properties || {};
  const required = inputSchema.required || [];

  return (
    <div style={{ padding: 24 }}>
      <Card>
        <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Space>
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(`/tools/${id}`)}>
              返回详情
            </Button>
            <Title level={4} style={{ margin: 0 }}>
              <ToolOutlined style={{ marginRight: 8 }} />
              测试 {tool.name}
            </Title>
          </Space>
          <Button icon={<InfoCircleOutlined />} onClick={() => navigate(`/tools/${id}`)}>
            查看详情
          </Button>
        </div>

        <Alert
          type="info"
          message={tool.description || '暂无描述'}
          style={{ marginBottom: 24 }}
        />

        {fileFieldsAnalysis.hasFileInput && (
          <Card size="small" style={{ marginBottom: 16, background: '#fafafa' }}>
            <Space direction="vertical" style={{ width: '100%' }}>
              <Space>
                <FileOutlined />
                <Text strong>文件上传</Text>
                <Tooltip title="上传文件后将自动转换为 base64 格式填充到对应的输入字段">
                  <InfoCircleOutlined style={{ color: '#999' }} />
                </Tooltip>
              </Space>
              <Upload
                showUploadList={false}
                beforeUpload={(file) => {
                  handleFileUpload(file);
                  return false;
                }}
                accept={fileInputConfig.accept || undefined}
                multiple={fileInputConfig.multiple}
              >
                <Button icon={<UploadOutlined />}>
                  选择文件上传
                </Button>
              </Upload>
              {uploadedFiles.size > 0 && (
                <Space direction="vertical" style={{ width: '100%' }}>
                  {Array.from(uploadedFiles.entries()).map(([field, file]) => (
                    <Alert
                      key={field}
                      type="success"
                      message={
                        <Space>
                          <FileOutlined />
                          <Text>{file.name}</Text>
                          <Text type="secondary">({(file.size / 1024).toFixed(2)} KB)</Text>
                          <Text type="secondary">→ {field}</Text>
                          <Button 
                            size="small" 
                            danger 
                            icon={<DeleteOutlined />}
                            onClick={() => handleRemoveFile(field)}
                          >
                            删除
                          </Button>
                        </Space>
                      }
                    />
                  ))}
                </Space>
              )}
            </Space>
          </Card>
        )}

        <Form
          form={form}
          layout="vertical"
          initialValues={Object.entries(properties).reduce((acc, [key, prop]: [string, any]) => {
            if (prop.default !== undefined) {
              if (prop.type === 'array' || prop.type === 'object') {
                acc[key] = JSON.stringify(prop.default, null, 2);
              } else {
                acc[key] = prop.default;
              }
            }
            return acc;
          }, {} as Record<string, any>)}
        >
          {Object.entries(properties).map(([key, prop]: [string, any]) => (
            <Form.Item
              key={key}
              name={key}
              label={
                <Space>
                  <Text strong>{key}</Text>
                  {required.includes(key) && <Text type="danger">*</Text>}
                  <Text type="secondary" style={{ fontWeight: 'normal' }}>
                    ({prop.type || 'any'})
                    {fileFieldsAnalysis.fileContentFields.includes(key) && ' - 文件内容'}
                    {key === fileFieldsAnalysis.filePathField && ' - 文件路径'}
                    {key === fileFieldsAnalysis.fileNameField && ' - 文件名'}
                  </Text>
                </Space>
              }
              help={prop.description}
              rules={required.includes(key) ? [{ required: true, message: '此参数为必填' }] : undefined}
              valuePropName={prop.type === 'boolean' ? 'checked' : 'value'}
            >
              {renderFormItem(key, prop)}
            </Form.Item>
          ))}

          {Object.keys(properties).length === 0 && (
            <Alert type="warning" message="此工具没有定义输入参数" />
          )}

          <Divider />

          <Space>
            <Button
              type="primary"
              icon={<PlayCircleOutlined />}
              onClick={handleExecute}
              loading={executeMutation.isPending}
            >
              执行工具
            </Button>
            <Button onClick={handleReset}>
              重置
            </Button>
          </Space>
        </Form>

        {(result || error) && (
          <>
            <Divider>执行结果</Divider>
            
            {error && (
              <Alert
                type="error"
                message="执行失败"
                description={error}
                style={{ marginBottom: 16 }}
              />
            )}

            {result && (
              <>
                {/* 检测并显示图片结果 */}
                {(() => {
                  const output = result.output || result;
                  const imageFields = Object.keys(output).filter(
                    key => key.toLowerCase().includes('image') || 
                           key.toLowerCase().includes('chart') ||
                           key.toLowerCase().includes('graph') ||
                           key.toLowerCase().includes('picture') ||
                           key.toLowerCase().includes('photo')
                  );
                  
                  if (imageFields.length > 0) {
                    return (
                      <Card size="small" title="生成结果" style={{ marginBottom: 16 }}>
                        {imageFields.map(field => {
                          const imageData = output[field];
                          if (imageData && typeof imageData === 'string' && 
                              (imageData.startsWith('data:image') || imageData.length > 100)) {
                            return (
                              <div key={field} style={{ marginBottom: 16 }}>
                                <Text type="secondary">{field}:</Text>
                                <div style={{ 
                                  marginTop: 8, 
                                  padding: 16, 
                                  background: '#f5f5f5', 
                                  borderRadius: 8,
                                  textAlign: 'center',
                                  overflow: 'auto'
                                }}>
                                  <img 
                                    src={imageData.startsWith('data:image') ? imageData : `data:image/png;base64,${imageData}`}
                                    alt={field}
                                    style={{ 
                                      maxWidth: '100%', 
                                      maxHeight: 500,
                                      borderRadius: 4,
                                      boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                                    }}
                                  />
                                </div>
                              </div>
                            );
                          }
                          return null;
                        })}
                        {/* 显示其他非图片字段 */}
                        {Object.entries(output)
                          .filter(([key]) => !imageFields.includes(key))
                          .map(([key, value]) => (
                            <div key={key} style={{ marginBottom: 8 }}>
                              <Text type="secondary">{key}:</Text>
                              <div style={{ marginTop: 4 }}>
                                {typeof value === 'string' && value.length > 100 ? 
                                  <Text code style={{ wordBreak: 'break-all' }}>{value.substring(0, 100)}...</Text> :
                                  <Text>{String(value)}</Text>
                                }
                              </div>
                            </div>
                          ))}
                      </Card>
                    );
                  }
                  return null;
                })()}

                {/* 显示完整的 JSON 数据 */}
                <Card size="small" title="返回数据 (JSON)" style={{ background: '#fafafa' }}>
                  <pre style={{ 
                    margin: 0, 
                    padding: 16, 
                    background: '#1e1e1e', 
                    color: '#d4d4d4',
                    borderRadius: 8,
                    overflow: 'auto',
                    maxHeight: 400,
                    fontSize: 12,
                  }}>
                    {JSON.stringify(result, null, 2)}
                  </pre>
                </Card>
              </>
            )}
          </>
        )}
      </Card>
    </div>
  );
};

export default ToolTestPage;
