import { jsPDF } from 'jspdf';
import type { TasteProfile, SwipeCategory } from '@/stores/types';

// ─── Types ──────────────────────────────────────────────────────────────────

interface LikedDesign {
  id: string;
  imageUrl: string;
  category: SwipeCategory;
  styleTags: string[];
  prompt: string;
  swipedAt: string;
}

interface ExportOptions {
  projectName: string;
  designs: LikedDesign[];
  tasteProfile?: TasteProfile;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

const CATEGORY_LABELS: Record<string, string> = {
  rendering: 'Rendering',
  floor_layout: 'Floor Layout',
  color_palette: 'Color Palette',
  axonometric: 'Axonometric',
  '3d_model': '3D Model',
  movement_flow: 'Movement Flow',
  material: 'Material',
  furniture: 'Furniture',
};

function getTopDimensions(
  profile: TasteProfile,
  count: number,
): Array<{ label: string; value: number }> {
  const all: Array<{ label: string; value: number }> = [];

  const sections: Array<{ key: keyof TasteProfile; prefix: string }> = [
    { key: 'style_vector', prefix: '' },
    { key: 'color_preferences', prefix: '' },
    { key: 'material_preferences', prefix: '' },
    { key: 'spatial_preferences', prefix: '' },
    { key: 'layout_preferences', prefix: '' },
    { key: 'furniture_preferences', prefix: '' },
  ];

  for (const section of sections) {
    const data = profile[section.key] as Record<string, number>;
    for (const [dim, val] of Object.entries(data)) {
      all.push({
        label: dim.replace(/_/g, ' '),
        value: val,
      });
    }
  }

  return all
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .slice(0, count);
}

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, { mode: 'cors' });
    const blob = await response.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

// ─── Main Export Function ───────────────────────────────────────────────────

export async function exportMoodBoardPDF(options: ExportOptions): Promise<void> {
  const { projectName, designs, tasteProfile } = options;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const pageWidth = 210;
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;

  // ─── Cover Page ──────────────────────────────────────────────────────────

  // Title
  doc.setFontSize(28);
  doc.setTextColor(40, 40, 40);
  doc.text('Mood Board', margin, 40);

  doc.setFontSize(14);
  doc.setTextColor(120, 120, 120);
  doc.text(projectName, margin, 52);

  doc.setFontSize(10);
  doc.text(`Generated ${new Date().toLocaleDateString()}`, margin, 60);
  doc.text(`${designs.length} curated designs`, margin, 66);

  // Taste profile summary on cover
  if (tasteProfile) {
    let y = 85;
    doc.setFontSize(12);
    doc.setTextColor(40, 40, 40);
    doc.text('Design Preferences', margin, y);
    y += 8;

    doc.setFontSize(9);
    doc.setTextColor(80, 80, 80);
    doc.text(`AI Confidence: ${(tasteProfile.confidence * 100).toFixed(0)}%`, margin, y);
    y += 8;

    const topDims = getTopDimensions(tasteProfile, 8);
    for (const dim of topDims) {
      const sign = dim.value >= 0 ? '+' : '';
      const barWidth = Math.abs(dim.value) * contentWidth * 0.4;
      const barColor = dim.value >= 0 ? [76, 175, 80] : [255, 152, 0];

      doc.setTextColor(60, 60, 60);
      doc.text(dim.label, margin, y);

      doc.setTextColor(100, 100, 100);
      doc.text(`${sign}${(dim.value * 100).toFixed(0)}%`, margin + 55, y);

      // Bar
      doc.setFillColor(barColor[0], barColor[1], barColor[2]);
      doc.rect(margin + 70, y - 3, barWidth, 3, 'F');

      y += 7;
    }

    // Keywords
    if (tasteProfile.conversation_keywords?.length > 0) {
      y += 4;
      doc.setFontSize(9);
      doc.setTextColor(100, 100, 100);
      doc.text(
        `Keywords: ${tasteProfile.conversation_keywords.join(', ')}`,
        margin,
        y,
      );
    }
  }

  // Footer
  doc.setFontSize(8);
  doc.setTextColor(160, 160, 160);
  doc.text('Created with Clawd Studio', margin, 280);

  // ─── Design Pages ────────────────────────────────────────────────────────

  // Group designs by category
  const grouped = new Map<SwipeCategory, LikedDesign[]>();
  for (const design of designs) {
    const existing = grouped.get(design.category) ?? [];
    existing.push(design);
    grouped.set(design.category, existing);
  }

  for (const [category, categoryDesigns] of grouped) {
    doc.addPage();

    // Category header
    doc.setFontSize(16);
    doc.setTextColor(40, 40, 40);
    doc.text(CATEGORY_LABELS[category] ?? category, margin, 20);

    doc.setFontSize(9);
    doc.setTextColor(120, 120, 120);
    doc.text(`${categoryDesigns.length} design${categoryDesigns.length > 1 ? 's' : ''}`, margin, 27);

    // Grid of images (2 columns)
    const colWidth = (contentWidth - 5) / 2;
    const imgHeight = colWidth * 0.75;
    let x = margin;
    let y = 35;

    for (let i = 0; i < Math.min(categoryDesigns.length, 6); i++) {
      const design = categoryDesigns[i];

      // Try to load image
      const dataUrl = await loadImageAsDataUrl(design.imageUrl);

      if (dataUrl) {
        try {
          doc.addImage(dataUrl, 'JPEG', x, y, colWidth, imgHeight);
        } catch {
          // If image fails, draw placeholder
          doc.setFillColor(230, 230, 230);
          doc.rect(x, y, colWidth, imgHeight, 'F');
          doc.setTextColor(160, 160, 160);
          doc.setFontSize(8);
          doc.text('Image unavailable', x + colWidth / 2 - 12, y + imgHeight / 2);
        }
      } else {
        doc.setFillColor(230, 230, 230);
        doc.rect(x, y, colWidth, imgHeight, 'F');
      }

      // Style tags below image
      if (design.styleTags.length > 0) {
        doc.setFontSize(7);
        doc.setTextColor(140, 140, 140);
        doc.text(design.styleTags.slice(0, 4).join(' · '), x, y + imgHeight + 4);
      }

      // Next column / row
      if (i % 2 === 0) {
        x = margin + colWidth + 5;
      } else {
        x = margin;
        y += imgHeight + 12;
      }

      // New page if needed
      if (y + imgHeight > 270 && i < categoryDesigns.length - 1) {
        doc.addPage();
        x = margin;
        y = 20;
      }
    }
  }

  // Save
  const fileName = `${projectName.replace(/\s+/g, '-').toLowerCase()}-moodboard.pdf`;
  doc.save(fileName);
}
