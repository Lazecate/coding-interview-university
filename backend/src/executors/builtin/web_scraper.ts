import type { BuiltinToolFunction } from '../../models/tool.types.js';

interface ExtractedContent {
  title: string;
  author?: string;
  publishDate?: string;
  content: string;
  summary?: string;
  tags?: string[];
  metadata: {
    source: string;
    engine: 'playwright' | 'cheerio' | 'fetch';
    url: string;
    crawlDate: string;
    contentSelector?: string;
    wordCount?: number;
  };
}

interface ScraperOptions {
  maxContentLength?: number;
  excludeSelectors?: string[];
  contentSelectors?: string[];
  engine?: 'playwright' | 'cheerio' | 'fetch' | 'auto';
  timeout?: number;
}

export const webScraper: BuiltinToolFunction = async (input) => {
  const { 
    url, 
    selector,
    engine = 'auto',
    timeout = 30000,
    contentSelectors,
    excludeSelectors,
  } = input as {
    url: string;
    selector?: string;
    engine?: 'playwright' | 'cheerio' | 'fetch' | 'auto';
    timeout?: number;
    contentSelectors?: string[];
    excludeSelectors?: string[];
  };

  const startTime = Date.now();
  console.log(`[WebScraper] 开始执行:`, {
    url,
    selector,
    engine,
    timeout,
    contentSelectors,
    excludeSelectors
  });

  if (!url) {
    console.error('[WebScraper] 缺少 URL 参数');
    return {
      success: false,
      error: 'URL 是必需参数',
    };
  }

  const options: ScraperOptions = {
    maxContentLength: 50000,
    timeout,
    contentSelectors: contentSelectors || (selector ? [selector] : undefined),
    excludeSelectors,
    engine,
  };

  try {
    let result: ExtractedContent;
    
    if (engine === 'auto') {
      console.log(`[WebScraper] 自动模式: 尝试 Playwright...`);
      try {
        result = await extractWithPlaywright(url, options);
        console.log(`[WebScraper] Playwright 成功`);
      } catch (pwError) {
        console.warn(`[WebScraper] Playwright 失败: ${pwError instanceof Error ? pwError.message : '未知错误'}, 回退到 Cheerio`);
        result = await extractWithCheerio(url, options);
        console.log(`[WebScraper] Cheerio 成功`);
      }
    } else if (engine === 'playwright') {
      console.log(`[WebScraper] 使用 Playwright 引擎`);
      result = await extractWithPlaywright(url, options);
    } else if (engine === 'cheerio') {
      console.log(`[WebScraper] 使用 Cheerio 引擎`);
      result = await extractWithCheerio(url, options);
    } else {
      console.log(`[WebScraper] 使用 Fetch 引擎`);
      result = await extractWithFetch(url, options);
    }

    const duration = Date.now() - startTime;
    console.log(`[WebScraper] 执行完成:`, {
      title: result.title,
      contentLength: result.content?.length || 0,
      wordCount: result.metadata?.wordCount,
      engine: result.metadata?.engine,
      duration: `${duration}ms`
    });
    
    return {
      ...result,
      _meta: {
        duration,
      }
    } as unknown as Record<string, unknown>;
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[WebScraper] 执行失败, 耗时: ${duration}ms:`, error);
    return {
      success: false,
      error: error instanceof Error ? error.message : '网页抓取失败',
      url,
      _meta: {
        duration,
      }
    };
  }
};

async function extractWithPlaywright(url: string, options: ScraperOptions): Promise<ExtractedContent> {
  const { chromium } = await import('playwright');
  
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  await page.goto(url, {
    waitUntil: 'domcontentloaded',
    timeout: options.timeout || 30000
  });

  const contentSelectors = options.contentSelectors || getDefaultContentSelectors();
  const excludeSelectors = options.excludeSelectors || getDefaultExcludeSelectors();

  const result = await page.evaluate((data: any) => {
    const selectors = data.selectors;
    const excludes = data.excludes;
    
    let usedSelector = '';
    let contentElement: any = null;

    // 找到内容最丰富的元素，而不是第一个超过100字符的
    let maxContentLength = 0;
    for (const selector of selectors) {
      // @ts-ignore - runs in browser
      const elements = document.querySelectorAll(selector);
      for (let i = 0; i < elements.length; i++) {
        const el = elements[i];
        const textLength = el.textContent?.length || 0;
        if (textLength > maxContentLength) {
          maxContentLength = textLength;
          contentElement = el;
          usedSelector = selector;
        }
      }
    }

    // @ts-ignore - runs in browser
    if (!contentElement) {
      // @ts-ignore - runs in browser
      contentElement = document.body;
    }

    const clonedContent = contentElement.cloneNode(true);

    excludes.forEach((selector: string) => {
      const elements = (clonedContent as any).querySelectorAll(selector);
      for (let i = 0; i < elements.length; i++) {
        elements[i].remove();
      }
    });

    // @ts-ignore - runs in browser
    const doc = document;
    // @ts-ignore - runs in browser
    const title = doc.querySelector('h1, h2, h3, [property="og:title"]')?.textContent?.trim() || '';
    // @ts-ignore - runs in browser
    const author = doc.querySelector('meta[name="author"]')?.getAttribute('content') ||
    // @ts-ignore - runs in browser
                    doc.querySelector('meta[property="article:author"]')?.getAttribute('content') ||
                    undefined;
    // @ts-ignore - runs in browser
    const publishDate = doc.querySelector('meta[property="article:published_time"]')?.getAttribute('content') ||
    // @ts-ignore - runs in browser
                        doc.querySelector('meta[property="og:article:published_time"]')?.getAttribute('content') ||
    // @ts-ignore - runs in browser
                        doc.querySelector('time')?.getAttribute('datetime') ||
                        undefined;
    // @ts-ignore - runs in browser
    const summary = doc.querySelector('meta[name="description"]')?.getAttribute('content') ||
    // @ts-ignore - runs in browser
                   doc.querySelector('meta[property="og:description"]')?.getAttribute('content') ||
                   undefined;
    
    const tags: string[] = [];
    // @ts-ignore - runs in browser
    doc.querySelectorAll('meta[property="article:tag"]').forEach((el: any) => {
      const tag = el.getAttribute('content');
      if (tag) tags.push(tag);
    });

    const textContent = (clonedContent as any).textContent || '';

    return {
      title,
      author,
      publishDate,
      summary,
      tags,
      textContent,
      usedSelector,
      maxContentLength
    };
  }, { selectors: contentSelectors, excludes: excludeSelectors });

  console.log(`[WebScraper] Playwright 选择了选择器: ${result.usedSelector}, 内容长度: ${result.maxContentLength}`);

  await browser.close();

  return formatResult(url, result.textContent, 'playwright', {
    title: result.title,
    author: result.author,
    publishDate: result.publishDate,
    summary: result.summary,
    tags: result.tags,
    contentSelector: result.usedSelector
  });
}

async function extractWithCheerio(url: string, options: ScraperOptions): Promise<ExtractedContent> {
  const cheerio = await import('cheerio');
  
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
      'Accept-Language': 'zh-CN,zh;q=0.9,en-US;q=0.5,en;q=0.3',
    },
    signal: AbortSignal.timeout(options.timeout || 30000),
  });

  const $ = cheerio.load(await response.text());

  const contentSelectors = options.contentSelectors || getDefaultContentSelectors();
  const excludeSelectors = options.excludeSelectors || getDefaultExcludeSelectors();

  let contentElement: any = null;
  let usedSelector = '';
  let maxContentLength = 0;

  // 找到内容最丰富的元素
  for (const selector of contentSelectors) {
    const elements = $(selector);
    elements.each((_i: number, el: any) => {
      const textLength = $(el).text().length;
      if (textLength > maxContentLength) {
        maxContentLength = textLength;
        contentElement = $(el);
        usedSelector = selector;
      }
    });
  }

  console.log(`[WebScraper] Cheerio 选择了选择器: ${usedSelector}, 内容长度: ${maxContentLength}`);

  if (!contentElement) {
    contentElement = $('body');
  }

  const clonedElement = contentElement.clone();

  excludeSelectors.forEach((selector: string) => {
    clonedElement.find(selector).remove();
  });

  const title = $('meta[property="og:title"]').attr('content') ||
                 $('title').text().trim() ||
                 $('h1').first().text().trim() ||
                 $('h2').first().text().trim() ||
                 '';
  const author = $('meta[name="author"]').attr('content') ||
                  $('meta[property="article:author"]').attr('content') ||
                  $('meta[property="og:article:author"]').attr('content') ||
                  $('.author').first().text().trim() ||
                  undefined;
  const publishDate = $('meta[property="article:published_time"]').attr('content') ||
                      $('meta[property="og:article:published_time"]').attr('content') ||
                      $('time').attr('datetime') ||
                      $('.publish-date').first().text().trim() ||
                      $('.date').first().text().trim() ||
                      undefined;
  const summary = $('meta[name="description"]').attr('content') ||
                  $('meta[property="og:description"]').attr('content') ||
                  $('meta[property="twitter:description"]').attr('content') ||
                  $('.summary').first().text().trim() ||
                  $('.excerpt').first().text().trim() ||
                  undefined;
  
  const tags: string[] = [];
  $('meta[property="article:tag"]').each((_i: number, el: any) => {
    const tag = $(el).attr('content');
    if (tag) tags.push(tag);
  });

  $('.tags a, .tag a').each((_i: number, el: any) => {
    const tag = $(el).text().trim();
    if (tag && !tags.includes(tag)) {
      tags.push(tag);
    }
  });

  const textContent = clonedElement.text();

  return formatResult(url, textContent, 'cheerio', {
    title,
    author,
    publishDate,
    summary,
    tags,
    contentSelector: usedSelector
  });
}

async function extractWithFetch(url: string, options: ScraperOptions): Promise<ExtractedContent> {
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; UtenonBot/1.0)',
    },
    signal: AbortSignal.timeout(options.timeout || 30000),
  });

  const html = await response.text();

  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : '';

  const descriptionMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i);
  const summary = descriptionMatch ? descriptionMatch[1].trim() : '';

  const textContent = html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return formatResult(url, textContent, 'fetch', {
    title,
    summary,
  });
}

function getDefaultContentSelectors(): string[] {
  return [
    'article',
    '[role="main"]',
    '[role="article"]',
    '.article-content',
    '.post-content',
    '.entry-content',
    '.content',
    '.main-content',
    '#main',
    'main'
  ];
}

function getDefaultExcludeSelectors(): string[] {
  return [
    'script',
    'style',
    'nav',
    'header',
    'footer',
    'aside',
    '[role="navigation"]',
    '[role="complementary"]',
    '[role="banner"]',
    '[role="contentinfo"]',
    '.ad',
    '.advertisement',
    '.sidebar',
    '.menu',
    '.navigation',
    '.comments',
    '.related-posts',
    'noscript'
  ];
}

function cleanText(text: string): string {
  return text
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&ldquo;/g, '"')
    .replace(/&rdquo;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&mdash;/g, '-')
    .replace(/&middot;/g, '.')
    .replace(/[|\|]/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();
}

function formatResult(
  url: string,
  content: string,
  engine: 'playwright' | 'cheerio' | 'fetch',
  extra?: {
    title?: string;
    author?: string;
    publishDate?: string;
    summary?: string;
    tags?: string[];
    contentSelector?: string;
  }
): ExtractedContent {
  const maxLength = 50000;
  const trimmedContent = content.length > maxLength ? content.substring(0, maxLength) + '...' : content;
  const cleanedContent = cleanText(trimmedContent);

  return {
    title: extra?.title || '',
    author: extra?.author,
    publishDate: extra?.publishDate,
    content: cleanedContent,
    summary: extra?.summary,
    tags: extra?.tags,
    metadata: {
      source: 'direct_url',
      engine,
      url,
      crawlDate: new Date().toISOString(),
      contentSelector: extra?.contentSelector,
      wordCount: cleanedContent.split(/\s+/).length
    }
  };
}
