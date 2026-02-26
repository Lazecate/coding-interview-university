import type { BuiltinToolFunction } from '../../models/tool.types.js';

interface ExtractedContent {
  title: string;
  author?: string;
  publishDate?: string;
  content: string;
  summary?: string;
  tags?: string[];
  images?: Array<{
    src: string;
    alt?: string;
    width?: number;
    height?: number;
  }>;
  metadata: {
    source: string;
    engine: 'playwright' | 'cheerio' | 'fetch';
    url: string;
    crawlDate: string;
    contentSelector?: string;
    wordCount?: number;
    imageCount?: number;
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
  
  const response = await page.goto(url, {
    waitUntil: 'networkidle',
    timeout: options.timeout || 30000
  });

  let contentSelectors = options.contentSelectors || getDefaultContentSelectors();
  const excludeSelectors = options.excludeSelectors || getDefaultExcludeSelectors();

  contentSelectors = getSiteSpecificSelectors(url, contentSelectors);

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

    const images: any[] = [];
    const contentImages = (clonedContent as any).querySelectorAll('img');
    contentImages.forEach((img: any) => {
      const src = img.src || img.getAttribute('data-src') || img.getAttribute('data-lazy-src');
      if (src && !src.startsWith('data:') && !src.includes('avatar') && !src.includes('icon') && !src.includes('logo')) {
        images.push({
          src: src,
          alt: img.alt || undefined,
          width: img.width || undefined,
          height: img.height || undefined
        });
      }
    });

    const textContent = (clonedContent as any).textContent || '';

    return {
      title,
      author,
      publishDate,
      summary,
      tags,
      textContent,
      images,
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
    images: result.images,
    contentSelector: result.usedSelector
  });
}

async function extractWithCheerio(url: string, options: ScraperOptions): Promise<ExtractedContent> {
  const cheerio = await import('cheerio');
  
  const isXiaohongshu = url.includes('xiaohongshu.com');
  const requestHeaders: Record<string, string> = isXiaohongshu ? {
    'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'zh-CN,zh;q=0.9,en-US;q=0.5,en;q=0.3',
    'Accept-Encoding': 'gzip, deflate, br',
    'Connection': 'keep-alive',
    'Cache-Control': 'no-cache',
    'Pragma': 'no-cache',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1'
  } : {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
    'Accept-Language': 'zh-CN,zh;q=0.9,en-US;q=0.5,en;q=0.3',
  };
  
  const response = await fetch(url, {
    headers: requestHeaders,
    signal: AbortSignal.timeout(options.timeout || 30000),
  });

  const $ = cheerio.load(await response.text());

  let contentSelectors = options.contentSelectors || getDefaultContentSelectors();
  const excludeSelectors = options.excludeSelectors || getDefaultExcludeSelectors();

  contentSelectors = getSiteSpecificSelectors(url, contentSelectors);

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

  const images: Array<{ src: string; alt?: string; width?: number; height?: number; }> = [];
  clonedElement.find('img').each((_i: number, el: any) => {
    const src = $(el).attr('src') || $(el).attr('data-src') || $(el).attr('data-lazy-src');
    if (src && !src.startsWith('data:') && !src.includes('avatar') && !src.includes('icon') && !src.includes('logo')) {
      images.push({
        src: src,
        alt: $(el).attr('alt') || undefined,
        width: parseInt($(el).attr('width') || '0') || undefined,
        height: parseInt($(el).attr('height') || '0') || undefined
      });
    }
  });

  const textContent = clonedElement.text();

  return formatResult(url, textContent, 'cheerio', {
    title,
    author,
    publishDate,
    summary,
    tags,
    images,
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
    'main',
    '.article-body',
    '.article__body',
    '.story-body',
    '.post-body',
    '.page-content',
    '.single-content',
    '.article__content',
    '.post__content',
    '.teaser-article',
    '.full-article',
    '.article__body-content',
    '.article-body-content',
    '[data-component="article-body"]',
    '.RichTextArticleBody',
    '.article-text',
    '.story-content',
    '.paywall-content'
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

function getSiteSpecificSelectors(url: string, defaultSelectors: string[]): string[] {
  const siteSpecificSelectors: Record<string, string[]> = {
    'technologyreview.com': [
      '.article__body',
      '.article-body',
      '.article-body-content',
      '.article__content',
      '.body-content',
      '.story-body',
      '[data-component="article-body"]',
      '.RichTextArticleBody'
    ],
    'douban.com': [
      '.note',
      '.note-content',
      '.content',
      '.bd',
      '.markdown-body',
      '.rich-content',
      '.topic-content',
      '.article'
    ],
    'medium.com': [
      '.articleBody',
      '.postArticle-content',
      '.article-content',
      '[data-component="paragraph"]'
    ],
    'substack.com': [
      '.article-content',
      '.post-content',
      '.body'
    ],
    'news.ycombinator.com': [
      '.comment',
      '.comment-body',
      '.main'
    ],
    'reddit.com': [
      '.shreddit-comment',
      '[data-testid="comment"]',
      '.post-content'
    ],
    'xiaohongshu.com': [
      '.note-detail',
      '.note-content',
      '.content',
      '.detail-content',
      '[class*="note"]',
      '[class*="content"]',
      '#detail-desc',
      '.user-generated-content'
    ]
  };

  for (const [domain, selectors] of Object.entries(siteSpecificSelectors)) {
    if (url.includes(domain)) {
      console.log(`[WebScraper] 检测到特定网站: ${domain}, 添加专属选择器`);
      return [...selectors, ...defaultSelectors];
    }
  }

  return defaultSelectors;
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
    images?: Array<{
      src: string;
      alt?: string;
      width?: number;
      height?: number;
    }>;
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
    images: extra?.images,
    metadata: {
      source: 'direct_url',
      engine,
      url,
      crawlDate: new Date().toISOString(),
      contentSelector: extra?.contentSelector,
      wordCount: cleanedContent.split(/\s+/).length,
      imageCount: extra?.images?.length || 0
    }
  };
}
