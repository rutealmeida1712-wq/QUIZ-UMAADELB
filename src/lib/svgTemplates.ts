import DOMPurify from 'dompurify';

export interface SvgLayerItem {
  id: string;
  label: string;
  visible: boolean;
}

export interface SvgTextField {
  id: string;
  label: string;
  value: string;
}

export interface SvgColorToken {
  id: string;
  label: string;
  value: string;
}

export interface SvgArtTemplate {
  id: string;
  name: string;
  description: string;
  aspectClass: string;
  viewBox: string;
  layers: SvgLayerItem[];
  texts: SvgTextField[];
  colors: SvgColorToken[];
  buildSvg: (
    layerOrder: SvgLayerItem[],
    texts: Record<string, string>,
    colors: Record<string, string>
  ) => string;
}

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const SVG_ART_TEMPLATES: SvgArtTemplate[] = [
  {
    id: 'banner-desafio',
    name: 'Banner de Desafio Diário',
    description: 'Arte horizontal para divulgar o desafio bíblico no grupo da mocidade.',
    aspectClass: 'aspect-[16/9]',
    viewBox: '0 0 1200 675',
    layers: [
      { id: 'bg', label: 'Fundo Arquitetônico', visible: true },
      { id: 'frame', label: 'Moldura Geométrica', visible: true },
      { id: 'emblem', label: 'Brasão Escudo & Livro', visible: true },
      { id: 'copy', label: 'Títulos e Referência', visible: true },
      { id: 'footer', label: 'Rodapé Institucional', visible: true },
    ],
    texts: [
      { id: 'kicker', label: 'Chamada superior', value: 'DESAFIO DIÁRIO · UMAADELB' },
      { id: 'title', label: 'Título principal', value: 'FORJADOS EM CRISTO' },
      { id: 'subtitle', label: 'Subtítulo', value: 'Provérbios 27:17 · Estudo Bíblico Interativo' },
      { id: 'cta', label: 'Texto inferior', value: 'Responda hoje no aplicativo oficial' },
    ],
    colors: [
      { id: 'bgPrimary', label: 'Fundo Principal', value: '#0E1726' },
      { id: 'accent', label: 'Dourado Forja', value: '#D9952C' },
      { id: 'surface', label: 'Linhas Secundárias', value: '#1D3557' },
      { id: 'text', label: 'Cor do Texto', value: '#FFFFFF' },
    ],
    buildSvg: (layers, t, c) => {
      const layerMap: Record<string, string> = {
        bg: `<g id="layer-bg">
          <rect width="1200" height="675" fill="${esc(c.bgPrimary)}"/>
          <polygon points="820,0 1200,0 1200,675 640,675" fill="${esc(c.surface)}" opacity="0.55"/>
          <circle cx="960" cy="310" r="240" fill="${esc(c.accent)}" opacity="0.09"/>
        </g>`,
        frame: `<g id="layer-frame">
          <rect x="44" y="44" width="1112" height="587" fill="none" stroke="${esc(c.accent)}" stroke-width="2" opacity="0.55"/>
          <line x1="92" y1="538" x2="1108" y2="538" stroke="${esc(c.accent)}" stroke-width="1" opacity="0.4"/>
        </g>`,
        emblem: `<g id="layer-emblem" transform="translate(895, 195)">
          <path d="M90 12 L162 42 V128 C162 184 128 228 90 250 C52 228 18 184 18 128 V42 Z" fill="${esc(c.surface)}" stroke="${esc(c.accent)}" stroke-width="6"/>
          <path d="M48 92 Q70 80 90 95 Q110 80 132 92 V168 Q110 156 90 171 Q70 156 48 168 Z" fill="none" stroke="${esc(c.accent)}" stroke-width="5"/>
          <line x1="90" y1="95" x2="90" y2="171" stroke="${esc(c.accent)}" stroke-width="4"/>
          <path d="M90 44 C98 56 108 62 100 76 C95 84 85 84 80 76 C72 62 82 56 90 44 Z" fill="${esc(c.accent)}"/>
        </g>`,
        copy: `<g id="layer-copy">
          <text x="92" y="180" fill="${esc(c.accent)}" font-family="Outfit, Arial, sans-serif" font-size="22" font-weight="700" letter-spacing="4">${esc(t.kicker)}</text>
          <text x="92" y="295" fill="${esc(c.text)}" font-family="Outfit, Arial, sans-serif" font-size="72" font-weight="800">${esc(t.title)}</text>
          <text x="92" y="365" fill="${esc(c.text)}" opacity="0.82" font-family="DM Sans, Arial, sans-serif" font-size="28" font-weight="400">${esc(t.subtitle)}</text>
          <rect x="92" y="420" width="96" height="5" fill="${esc(c.accent)}"/>
        </g>`,
        footer: `<g id="layer-footer">
          <text x="92" y="590" fill="${esc(c.text)}" opacity="0.9" font-family="DM Sans, Arial, sans-serif" font-size="22" font-weight="600">${esc(t.cta)}</text>
          <text x="1108" y="590" text-anchor="end" fill="${esc(c.accent)}" font-family="JetBrains Mono, monospace" font-size="18" font-weight="500">AD EL' BETEL</text>
        </g>`,
      };
      const inner = layers
        .filter((l) => l.visible)
        .map((l) => layerMap[l.id] || '')
        .join('\n');
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" width="1200" height="675">${inner}</svg>`;
    },
  },
  {
    id: 'certificado-destaque',
    name: 'Certificado de Destaque',
    description: 'Certificado editável para homenagear o líder do ranking do mês.',
    aspectClass: 'aspect-[16/9]',
    viewBox: '0 0 1200 675',
    layers: [
      { id: 'bg', label: 'Fundo Papel Claro', visible: true },
      { id: 'border', label: 'Bordas Clássicas', visible: true },
      { id: 'seal', label: 'Selo Comemorativo', visible: true },
      { id: 'copy', label: 'Dados do Homenageado', visible: true },
      { id: 'sign', label: 'Assinatura & Data', visible: true },
    ],
    texts: [
      { id: 'heading', label: 'Título do certificado', value: 'CERTIFICADO DE MÉRITO BÍBLICO' },
      { id: 'recipient', label: 'Nome do participante', value: 'Nome do Participante' },
      { id: 'reason', label: 'Motivo do reconhecimento', value: 'Destaque em dedicação e conhecimento das Escrituras na UMAADELB.' },
      { id: 'footerText', label: 'Assinatura / Mês', value: 'Liderança UMAADELB · El\' Betel' },
    ],
    colors: [
      { id: 'bgPrimary', label: 'Cor do Fundo', value: '#FAF8F4' },
      { id: 'accent', label: 'Dourado Selo', value: '#B87314' },
      { id: 'surface', label: 'Azul Marinho', value: '#0E1726' },
      { id: 'text', label: 'Cor da Tinta', value: '#1C2434' },
    ],
    buildSvg: (layers, t, c) => {
      const layerMap: Record<string, string> = {
        bg: `<g id="layer-bg">
          <rect width="1200" height="675" fill="${esc(c.bgPrimary)}"/>
          <rect x="0" y="0" width="1200" height="18" fill="${esc(c.surface)}"/>
          <rect x="0" y="657" width="1200" height="18" fill="${esc(c.surface)}"/>
        </g>`,
        border: `<g id="layer-border">
          <rect x="48" y="54" width="1104" height="567" fill="none" stroke="${esc(c.accent)}" stroke-width="3"/>
          <rect x="62" y="68" width="1076" height="539" fill="none" stroke="${esc(c.surface)}" stroke-width="1" opacity="0.35"/>
        </g>`,
        seal: `<g id="layer-seal" transform="translate(960, 440)">
          <circle cx="70" cy="70" r="64" fill="${esc(c.surface)}"/>
          <circle cx="70" cy="70" r="54" fill="none" stroke="${esc(c.accent)}" stroke-width="3"/>
          <path d="M50 56 Q60 48 70 58 Q80 48 90 56 V88 Q80 80 70 90 Q60 80 50 88 Z" fill="none" stroke="${esc(c.accent)}" stroke-width="3"/>
          <text x="70" y="114" text-anchor="middle" fill="${esc(c.accent)}" font-family="Outfit, Arial, sans-serif" font-size="11" font-weight="700" letter-spacing="2">UMAADELB</text>
        </g>`,
        copy: `<g id="layer-copy">
          <text x="600" y="165" text-anchor="middle" fill="${esc(c.accent)}" font-family="Outfit, Arial, sans-serif" font-size="22" font-weight="700" letter-spacing="5">${esc(t.heading)}</text>
          <text x="600" y="220" text-anchor="middle" fill="${esc(c.text)}" opacity="0.7" font-family="DM Sans, Arial, sans-serif" font-size="20">Conferido com honra a</text>
          <text x="600" y="310" text-anchor="middle" fill="${esc(c.surface)}" font-family="Outfit, Arial, sans-serif" font-size="60" font-weight="800">${esc(t.recipient)}</text>
          <line x1="280" y1="336" x2="920" y2="336" stroke="${esc(c.accent)}" stroke-width="2"/>
          <text x="600" y="395" text-anchor="middle" fill="${esc(c.text)}" opacity="0.85" font-family="DM Sans, Arial, sans-serif" font-size="24">${esc(t.reason)}</text>
        </g>`,
        sign: `<g id="layer-sign">
          <line x1="160" y1="535" x2="540" y2="535" stroke="${esc(c.surface)}" stroke-width="1.5"/>
          <text x="350" y="568" text-anchor="middle" fill="${esc(c.surface)}" font-family="DM Sans, Arial, sans-serif" font-size="18" font-weight="600">${esc(t.footerText)}</text>
        </g>`,
      };
      const inner = layers
        .filter((l) => l.visible)
        .map((l) => layerMap[l.id] || '')
        .join('\n');
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" width="1200" height="675">${inner}</svg>`;
    },
  },
  {
    id: 'quadrado-aviso',
    name: 'Card Quadrado (Redes Sociais)',
    description: 'Post 1:1 para avisos rápidos, versículo da semana e cultos.',
    aspectClass: 'aspect-square',
    viewBox: '0 0 900 900',
    layers: [
      { id: 'bg', label: 'Plano de Fundo', visible: true },
      { id: 'bars', label: 'Barras Geométricas', visible: true },
      { id: 'copy', label: 'Mensagem Central', visible: true },
      { id: 'brand', label: 'Assinatura UMAADELB', visible: true },
    ],
    texts: [
      { id: 'kicker', label: 'Etiqueta', value: 'VERSÍCULO DA SEMANA' },
      { id: 'quote', label: 'Frase principal', value: 'Ninguém despreze a tua mocidade.' },
      { id: 'ref', label: 'Referência', value: '1 Timóteo 4:12' },
      { id: 'brandText', label: 'Rodapé', value: 'UMAADELB · JOVENS FORJADOS EM CRISTO' },
    ],
    colors: [
      { id: 'bgPrimary', label: 'Fundo Principal', value: '#16243A' },
      { id: 'accent', label: 'Destaque Âmbar', value: '#D9952C' },
      { id: 'surface', label: 'Faixa Lateral', value: '#0E1726' },
      { id: 'text', label: 'Cor do Texto', value: '#FFFFFF' },
    ],
    buildSvg: (layers, t, c) => {
      const layerMap: Record<string, string> = {
        bg: `<g id="layer-bg">
          <rect width="900" height="900" fill="${esc(c.bgPrimary)}"/>
          <rect x="0" y="0" width="900" height="220" fill="${esc(c.surface)}" opacity="0.65"/>
        </g>`,
        bars: `<g id="layer-bars">
          <rect x="76" y="76" width="84" height="8" fill="${esc(c.accent)}"/>
          <rect x="76" y="730" width="748" height="2" fill="${esc(c.accent)}" opacity="0.5"/>
          <circle cx="775" cy="140" r="34" fill="none" stroke="${esc(c.accent)}" stroke-width="3" opacity="0.6"/>
        </g>`,
        copy: `<g id="layer-copy">
          <text x="76" y="135" fill="${esc(c.accent)}" font-family="Outfit, Arial, sans-serif" font-size="22" font-weight="700" letter-spacing="4">${esc(t.kicker)}</text>
          <text x="76" y="420" fill="${esc(c.text)}" font-family="Outfit, Arial, sans-serif" font-size="60" font-weight="800">${esc(t.quote.slice(0, 26))}</text>
          ${t.quote.length > 26 ? `<text x="76" y="492" fill="${esc(c.text)}" font-family="Outfit, Arial, sans-serif" font-size="60" font-weight="800">${esc(t.quote.slice(26, 54))}</text>` : ''}
          <text x="76" y="600" fill="${esc(c.accent)}" font-family="DM Sans, Arial, sans-serif" font-size="32" font-weight="600">${esc(t.ref)}</text>
        </g>`,
        brand: `<g id="layer-brand">
          <text x="76" y="795" fill="${esc(c.text)}" opacity="0.88" font-family="Outfit, Arial, sans-serif" font-size="20" font-weight="600" letter-spacing="2">${esc(t.brandText)}</text>
        </g>`,
      };
      const inner = layers
        .filter((l) => l.visible)
        .map((l) => layerMap[l.id] || '')
        .join('\n');
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 900" width="900" height="900">${inner}</svg>`;
    },
  },
];

export function sanitizeSvgMarkup(rawSvg: string): string {
  return DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } });
}
