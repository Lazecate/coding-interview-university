# -*- coding: utf-8 -*-
"""
数据可视化工具
支持将 CSV、Excel 等数据表格转换为可视化图表
输出 base64 编码的图片，可在 Agent 对话中显示
"""

import json
import base64
import io
import pandas as pd
import matplotlib.pyplot as plt
import matplotlib
matplotlib.use('Agg')  # 使用非交互式后端

# 配置中文字体支持
plt.rcParams['font.sans-serif'] = ['Arial Unicode MS', 'PingFang SC', 'Heiti TC', 'STHeiti', 'SimHei', 'Microsoft YaHei', 'WenQuanYi Micro Hei']
plt.rcParams['axes.unicode_minus'] = False

def main(input_data):
    """
    主函数：将数据表格转换为可视化图表
    
    @param input_data - 输入参数，包含：
        - data: 数据内容（base64 编码的文件或 JSON 数组）
        - data_type: 数据类型 ('csv', 'excel', 'json')
        - chart_type: 图表类型 ('bar', 'line', 'pie', 'scatter', 'area', 'histogram')
        - x_column: X 轴列名
        - y_column: Y 轴列名（可以是单个列名或列名数组）
        - title: 图表标题（可选）
        - x_label: X 轴标签（可选）
        - y_label: Y 轴标签（可选）
        - width: 图表宽度（可选，默认 800）
        - height: 图表高度（可选，默认 600）
    @returns 包含 base64 编码图片的字典
    """
    try:
        # 提取参数
        data = input_data.get('data')
        data_type = input_data.get('data_type', 'json')
        chart_type = input_data.get('chart_type', 'bar')
        x_column = input_data.get('x_column')
        y_column = input_data.get('y_column')
        title = input_data.get('title', '')
        x_label = input_data.get('x_label', '')
        y_label = input_data.get('y_label', '')
        width = input_data.get('width', 800)
        height = input_data.get('height', 600)
        
        # 验证必要参数
        if not data:
            return {'success': False, 'error': '缺少数据参数'}
        if not x_column:
            return {'success': False, 'error': '缺少 x_column 参数'}
        if not y_column:
            return {'success': False, 'error': '缺少 y_column 参数'}
        
        # 解析数据
        df = parse_data(data, data_type)
        if df is None:
            return {'success': False, 'error': f'无法解析 {data_type} 格式的数据'}
        
        # 验证列是否存在
        if x_column not in df.columns:
            return {'success': False, 'error': f'列 "{x_column}" 不存在，可用列：{list(df.columns)}'}
        
        y_columns = [y_column] if isinstance(y_column, str) else y_column
        for col in y_columns:
            if col not in df.columns:
                return {'success': False, 'error': f'列 "{col}" 不存在，可用列：{list(df.columns)}'}
        
        # 创建图表
        fig, ax = plt.subplots(figsize=(width/100, height/100), dpi=100)
        
        # 根据图表类型绘制
        if chart_type == 'bar':
            draw_bar_chart(df, x_column, y_columns, ax)
        elif chart_type == 'line':
            draw_line_chart(df, x_column, y_columns, ax)
        elif chart_type == 'pie':
            draw_pie_chart(df, x_column, y_columns[0], ax)
        elif chart_type == 'scatter':
            draw_scatter_chart(df, x_column, y_columns[0], ax)
        elif chart_type == 'area':
            draw_area_chart(df, x_column, y_columns, ax)
        elif chart_type == 'histogram':
            draw_histogram(df, x_column, ax)
        else:
            return {'success': False, 'error': f'不支持的图表类型：{chart_type}'}
        
        # 设置标题和标签
        if title:
            ax.set_title(title, fontsize=14, fontweight='bold')
        if x_label:
            ax.set_xlabel(x_label)
        if y_label:
            ax.set_ylabel(y_label)
        
        # 调整布局
        plt.tight_layout()
        
        # 转换为 base64 图片
        buffer = io.BytesIO()
        fig.savefig(buffer, format='png', dpi=100, bbox_inches='tight')
        buffer.seek(0)
        image_base64 = base64.b64encode(buffer.getvalue()).decode('utf-8')
        plt.close(fig)
        
        # 返回结果
        return {
            'success': True,
            'image': f'data:image/png;base64,{image_base64}',
            'chart_type': chart_type,
            'data_rows': len(df),
            'columns': list(df.columns)
        }
        
    except Exception as e:
        return {'success': False, 'error': str(e)}


def parse_data(data, data_type):
    """
    解析数据
    
    @param data - 数据内容
    @param data_type - 数据类型
    @returns pandas DataFrame 或 None
    """
    try:
        if data_type == 'json':
            # JSON 数据（数组或对象）
            if isinstance(data, str):
                # 如果是字符串，尝试解析为 JSON
                data = json.loads(data)
            return pd.DataFrame(data)
        
        elif data_type == 'csv':
            # CSV 数据
            if isinstance(data, str) and data.startswith('data:'):
                # Base64 编码的文件
                base64_part = data.split(',', 1)[1]
                file_bytes = base64.b64decode(base64_part)
                return pd.read_csv(io.BytesIO(file_bytes))
            else:
                # 纯文本 CSV
                return pd.read_csv(io.StringIO(data))
        
        elif data_type == 'excel':
            # Excel 数据（需要 base64 编码）
            if isinstance(data, str) and data.startswith('data:'):
                base64_part = data.split(',', 1)[1]
                file_bytes = base64.b64decode(base64_part)
                return pd.read_excel(io.BytesIO(file_bytes))
            else:
                return None
        
        else:
            return None
            
    except Exception as e:
        print(f"解析数据失败: {e}")
        return None


def draw_bar_chart(df, x_column, y_columns, ax):
    """
    绘制柱状图
    """
    x = df[x_column]
    width = 0.8 / len(y_columns)
    
    for i, col in enumerate(y_columns):
        offset = (i - len(y_columns)/2 + 0.5) * width
        ax.bar(x.astype(str) + offset if len(y_columns) > 1 else x.astype(str), 
               df[col], width=width, label=col, alpha=0.8)
    
    if len(y_columns) > 1:
        ax.legend()
    ax.tick_params(axis='x', rotation=45)


def draw_line_chart(df, x_column, y_columns, ax):
    """
    绘制折线图
    """
    for col in y_columns:
        ax.plot(df[x_column].astype(str), df[col], marker='o', label=col, linewidth=2)
    
    if len(y_columns) > 1:
        ax.legend()
    ax.tick_params(axis='x', rotation=45)
    ax.grid(True, alpha=0.3)


def draw_pie_chart(df, x_column, y_column, ax):
    """
    绘制饼图
    """
    ax.pie(df[y_column], labels=df[x_column].astype(str), autopct='%1.1f%%', startangle=90)
    ax.axis('equal')


def draw_scatter_chart(df, x_column, y_column, ax):
    """
    绘制散点图
    """
    ax.scatter(df[x_column], df[y_column], alpha=0.6, s=50)
    ax.grid(True, alpha=0.3)


def draw_area_chart(df, x_column, y_columns, ax):
    """
    绘制面积图
    """
    ax.stackplot(df[x_column].astype(str), [df[col] for col in y_columns], 
                 labels=y_columns, alpha=0.7)
    ax.legend(loc='upper left')
    ax.tick_params(axis='x', rotation=45)


def draw_histogram(df, column, ax):
    """
    绘制直方图
    """
    ax.hist(df[column], bins=20, alpha=0.7, edgecolor='black')
    ax.grid(True, alpha=0.3)


# 执行主函数
if __name__ == "__main__":
    # 从 stdin 读取输入
    input_json = sys.stdin.read()
    try:
        _input = json.loads(input_json) if input_json else {}
    except json.JSONDecodeError:
        _input = {}
    
    result = main(_input)
    print("===JSON_OUTPUT===")
    print(json.dumps(result, ensure_ascii=False))
    print("===END_JSON_OUTPUT===")
