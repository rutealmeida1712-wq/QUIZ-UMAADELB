import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Layers,
  Palette,
  Type,
} from 'lucide-react';
import {
  sanitizeSvgMarkup,
  SVG_ART_TEMPLATES,
  type SvgLayerItem,
} from '../lib/svgTemplates';

export function ArtStudioView() {
  const [templateId, setTemplateId] = useState(SVG_ART_TEMPLATES[0].id);
  const template =
    SVG_ART_TEMPLATES.find((t) => t.id === templateId) || SVG_ART_TEMPLATES[0];

  const [layers, setLayers] = useState<SvgLayerItem[]>(template.layers);
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(template.texts.map((t) => [t.id, t.value]))
  );
  const [colors, setColors] = useState<Record<string, string>>(() =>
    Object.fromEntries(template.colors.map((c) => [c.id, c.value]))
  );

  function selectTemplate(id: string) {
    const next = SVG_ART_TEMPLATES.find((t) => t.id === id);
    if (!next) return;
    setTemplateId(id);
    setLayers(next.layers.map((l) => ({ ...l })));
    setTexts(Object.fromEntries(next.texts.map((t) => [t.id, t.value])));
    setColors(Object.fromEntries(next.colors.map((c) => [c.id, c.value])));
  }

  function toggleLayer(id: string) {
    setLayers((prev) =>
      prev.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l))
    );
  }

  function moveLayer(idx: number, dir: -1 | 1) {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= layers.length) return;
    const copy = [...layers];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    setLayers(copy);
  }

  const sanitizedSvg = useMemo(() => {
    const raw = template.buildSvg(layers, texts, colors);
    return sanitizeSvgMarkup(raw);
  }, [template, layers, texts, colors]);

  function handleDownload() {
    const blob = new Blob([sanitizedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `umaadelb-${template.id}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0E1726]">
            Estúdio de Artes em Camadas
          </h2>
          <p className="text-sm text-[#5A6577] mt-0.5">
            Personalize banners, certificados e avisos em SVG editável, organize camadas e exporte
            para compartilhar com os jovens.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0E1726] text-white text-sm font-medium hover:bg-[#1D3557] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Exportar .svg
        </button>
      </div>

      {/* Template Switcher */}
      <div className="flex items-center gap-1 p-1 bg-[#E9ECEF] rounded-lg overflow-x-auto max-w-full w-fit">
        {SVG_ART_TEMPLATES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => selectTemplate(t.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              t.id === templateId
                ? 'bg-white text-[#0E1726] shadow-sm'
                : 'text-[#5A6577] hover:text-[#0E1726]'
            }`}
          >
            {t.name}
          </button>
        ))}
      </div>

      {/* Workspace Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Live Sanitized SVG Canvas */}
        <div className="lg:col-span-7 bg-[#E9ECEF] border border-[#E2E6ED] rounded-xl p-4 sm:p-6 flex items-center justify-center">
          <div
            className={`w-full ${template.aspectClass} max-w-[680px] rounded-lg overflow-hidden shadow-md bg-white [&>svg]:w-full [&>svg]:h-full [&>svg]:block`}
            dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
          />
        </div>

        {/* Controls Deck */}
        <div className="lg:col-span-5 space-y-5">
          {/* Layer Order & Visibility */}
          <div className="bg-white border border-[#E2E6ED] rounded-xl p-5 space-y-3">
            <h3 className="text-xs font-semibold tracking-wider text-[#5A6577] uppercase flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#B87314]" />
              Camadas (ordem de renderização)
            </h3>
            <ul className="divide-y divide-[#E2E6ED]">
              {layers.map((layer, idx) => (
                <li
                  key={layer.id}
                  className="py-2 flex items-center justify-between gap-2 text-sm"
                >
                  <button
                    type="button"
                    onClick={() => toggleLayer(layer.id)}
                    className={`flex items-center gap-2 text-left flex-1 min-w-0 cursor-pointer ${
                      layer.visible ? 'text-[#0E1726] font-medium' : 'text-[#5A6577] line-through'
                    }`}
                  >
                    {layer.visible ? (
                      <Eye className="w-4 h-4 text-[#B87314] shrink-0" />
                    ) : (
                      <EyeOff className="w-4 h-4 text-[#94A3B8] shrink-0" />
                    )}
                    <span className="truncate">{layer.label}</span>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveLayer(idx, -1)}
                      disabled={idx === 0}
                      title="Mover para baixo"
                      aria-label={`Mover camada ${layer.label} para trás`}
                      className="p-1 rounded hover:bg-[#F4F5F7] text-[#5A6577] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveLayer(idx, 1)}
                      disabled={idx === layers.length - 1}
                      title="Mover para cima"
                      aria-label={`Mover camada ${layer.label} para frente`}
                      className="p-1 rounded hover:bg-[#F4F5F7] text-[#5A6577] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Live Text Fields */}
          <div className="bg-white border border-[#E2E6ED] rounded-xl p-5 space-y-3">
            <h3 className="text-xs font-semibold tracking-wider text-[#5A6577] uppercase flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5 text-[#B87314]" />
              Textos editáveis
            </h3>
            <div className="space-y-3">
              {template.texts.map((field) => (
                <div key={field.id}>
                  <label className="block text-xs font-medium text-[#5A6577] mb-1">
                    {field.label}
                  </label>
                  <input
                    type="text"
                    value={texts[field.id] ?? ''}
                    onChange={(e) =>
                      setTexts((prev) => ({ ...prev, [field.id]: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E6ED] bg-[#F9FAFB] text-sm text-[#0E1726] focus:outline-none focus:ring-2 focus:ring-[#B87314]"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Colors */}
          <div className="bg-white border border-[#E2E6ED] rounded-xl p-5 space-y-3">
            <h3 className="text-xs font-semibold tracking-wider text-[#5A6577] uppercase flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-[#B87314]" />
              Paleta de cores
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {template.colors.map((c) => (
                <label key={c.id} className="flex items-center gap-2.5 text-xs text-[#0E1726]">
                  <input
                    type="color"
                    value={colors[c.id] || c.value}
                    onChange={(e) =>
                      setColors((prev) => ({ ...prev, [c.id]: e.target.value }))
                    }
                    className="w-8 h-8 rounded border border-[#E2E6ED] cursor-pointer bg-transparent"
                  />
                  <span className="truncate font-medium">{c.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
