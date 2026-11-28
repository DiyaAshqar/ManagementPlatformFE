interface ReportDocument {
  title: string;
  language: string;
  body: string;
  rtl?: boolean;
  orientation?: 'portrait' | 'landscape';
  styles?: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildReportTitle(title: string, subtitle?: string | null): string {
  const subtitleHtml = subtitle ? `<h2 class="cover-project-name"><bdi>${escapeHtml(subtitle)}</bdi></h2>` : '';
  return `<h1 class="cover-title">${escapeHtml(title)}</h1>${subtitleHtml}`;
}

export function buildReportDocument({ title, language, body, rtl, orientation, styles = '' }: ReportDocument): string {
  const stylesheet = 'assets/styles/report-document.css';
  const stylesheetUrl = typeof document === 'undefined' || !document.baseURI
    ? stylesheet
    : new URL(stylesheet, document.baseURI).href;
  const direction = (rtl ?? /^ar(?:-|$)/i.test(language)) ? 'rtl' : 'ltr';
  const pageOrientation = orientation ? `@page { size: A4 ${orientation}; }` : '';
  return `<!DOCTYPE html>
<html lang="${escapeHtml(language)}" dir="${direction}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="${escapeHtml(stylesheetUrl)}">
${pageOrientation || styles ? `<style>${pageOrientation}${styles}</style>` : ''}
</head>
<body class="report-document">
${body}
</body>
</html>`;
}
