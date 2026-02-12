
import { SubtitleSegment } from '../types';

export const generateSRT = (segments: SubtitleSegment[], type: 'EN' | 'CN' | 'BILINGUAL'): string => {
  return segments
    .map((seg, index) => {
      let text = '';
      if (type === 'EN') text = seg.english;
      else if (type === 'CN') text = seg.chinese;
      else text = `${seg.english}\n${seg.chinese}`;

      return `${index + 1}\n${seg.startTime} --> ${seg.endTime}\n${text}\n`;
    })
    .join('\n');
};

export const downloadFile = (content: string, filename: string) => {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
