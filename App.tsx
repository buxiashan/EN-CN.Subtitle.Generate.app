
import React, { useState } from 'react';
import { AppStatus, ProcessingState, SubtitleSegment } from './types';
import { processVideoWithGemini } from './services/geminiService';
import { generateSRT, downloadFile } from './utils/srtUtils';

const INLINE_DATA_LIMIT = 20 * 1024 * 1024; // 20MB limit for direct Base64 upload

const App: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [state, setState] = useState<ProcessingState>({
    status: AppStatus.IDLE,
    progress: 0,
    message: 'Ready to start'
  });
  const [segments, setSegments] = useState<SubtitleSegment[]>([]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      // 5GB is the upper limit for UI selection, but we warn about the 20MB API limit
      if (selectedFile.size > 5 * 1024 * 1024 * 1024) {
        setState({ status: AppStatus.ERROR, progress: 0, message: 'Error', error: 'File exceeds 5GB limit.' });
        return;
      }
      setFile(selectedFile);
      setYoutubeUrl('');
      setState({ 
        status: AppStatus.IDLE, 
        progress: 0, 
        message: selectedFile.size > INLINE_DATA_LIMIT 
          ? `Warning: ${selectedFile.name} is large. Large files (>20MB) may fail direct AI upload.`
          : `Selected: ${selectedFile.name}` 
      });
    }
  };

  const convertToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        // Robust splitting of data URL
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        resolve(base64);
      };
      reader.onerror = () => reject(new Error("Failed to read file into memory."));
      reader.readAsDataURL(file);
    });
  };

  const startProcessing = async () => {
    if (!file && !youtubeUrl) {
      setState(prev => ({ ...prev, status: AppStatus.ERROR, error: 'Please provide a source.' }));
      return;
    }

    try {
      setState({ status: AppStatus.UPLOADING, progress: 10, message: 'Encoding video...' });

      let base64Data = '';
      let mimeType = 'video/mp4';

      if (file) {
        // Normalize MIME type
        mimeType = file.type || 'video/mp4';
        if (mimeType === 'video/quicktime') mimeType = 'video/mp4'; // Gemini prefers MP4 container

        base64Data = await convertToBase64(file);
      } else {
        setState({ status: AppStatus.ERROR, progress: 0, message: 'Error', error: 'YouTube URLs currently require a backend proxy. Please upload the video file directly.' });
        return;
      }

      setState({ status: AppStatus.PROCESSING, progress: 40, message: 'AI processing (Transcription & Translation)...' });
      
      const results = await processVideoWithGemini(base64Data, mimeType, (msg) => {
        setState(prev => ({ ...prev, message: msg }));
      });

      setSegments(results);
      setState({ status: AppStatus.COMPLETED, progress: 100, message: 'Processing finished successfully.' });
    } catch (err: any) {
      setState({ 
        status: AppStatus.ERROR, 
        progress: 0, 
        message: 'Failed', 
        error: err.message || "An unexpected error occurred during processing."
      });
    }
  };

  const handleDownload = (type: 'EN' | 'CN' | 'BILINGUAL') => {
    if (segments.length === 0) return;
    const filename = `subtitles_${type.toLowerCase()}_${Date.now()}.srt`;
    const content = generateSRT(segments, type);
    downloadFile(content, filename);
  };

  const reset = () => {
    setFile(null);
    setYoutubeUrl('');
    setSegments([]);
    setState({ status: AppStatus.IDLE, progress: 0, message: 'Ready to start' });
  };

  return (
    <div className="min-h-screen p-4 md:p-8 flex flex-col items-center">
      <header className="w-full max-w-4xl text-center mb-12">
        <h1 className="text-4xl md:text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-600 mb-2">
          Bilingual Subtitle Pro
        </h1>
        <p className="text-slate-400 text-lg">Professional Grade Video Translation</p>
      </header>

      <main className="w-full max-w-3xl bg-slate-800/40 backdrop-blur-xl rounded-3xl border border-slate-700 p-6 md:p-10 shadow-2xl">
        <section className="space-y-6">
          <div className="flex flex-col space-y-2">
            <label className="text-xs font-bold uppercase tracking-widest text-slate-500 ml-1">Video Source</label>
            <div className="relative group">
              <input type="file" accept="video/*" onChange={handleFileChange} className="hidden" id="video-upload" />
              <label
                htmlFor="video-upload"
                className={`flex items-center justify-center w-full px-6 py-10 border-2 border-dashed rounded-2xl cursor-pointer transition-all ${
                  file ? 'border-cyan-500 bg-cyan-500/5' : 'border-slate-700 hover:border-slate-500 bg-slate-900/30'
                }`}
              >
                <div className="text-center">
                  <i className={`fas ${file ? 'fa-file-video text-cyan-400' : 'fa-upload text-slate-600'} text-3xl mb-3`}></i>
                  <p className="text-slate-200 font-semibold">{file ? file.name : 'Upload Video File'}</p>
                  <p className="text-slate-500 text-xs mt-1">
                    {file ? `${(file.size / (1024 * 1024)).toFixed(2)} MB` : 'MP4, MOV up to 5GB'}
                  </p>
                </div>
              </label>
            </div>
            {file && file.size > INLINE_DATA_LIMIT && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 flex items-center gap-3 text-amber-400 text-xs">
                <i className="fas fa-exclamation-triangle"></i>
                <p>This file is large. Direct AI processing might fail due to payload limits.</p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-4 py-2">
            <div className="flex-grow border-t border-slate-700"></div>
            <span className="text-slate-600 text-xs font-black italic">OR</span>
            <div className="flex-grow border-t border-slate-700"></div>
          </div>

          <div className="relative group">
            <input
              type="text"
              placeholder="Paste YouTube Link (Experimental)"
              value={youtubeUrl}
              onChange={(e) => { setYoutubeUrl(e.target.value); setFile(null); }}
              className="w-full bg-slate-900/50 border border-slate-700 rounded-xl py-4 px-12 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 transition-all text-slate-200"
            />
            <i className="fab fa-youtube absolute left-4 top-1/2 -translate-y-1/2 text-slate-600 group-focus-within:text-red-500 transition-colors"></i>
          </div>
        </section>

        <section className="mt-8">
          {state.status === AppStatus.IDLE && (
            <button
              onClick={startProcessing}
              disabled={!file && !youtubeUrl}
              className="w-full bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-700 disabled:text-slate-500 text-white font-black py-4 rounded-xl shadow-xl transition-all flex items-center justify-center gap-3"
            >
              <i className="fas fa-bolt"></i>
              START GENERATING
            </button>
          )}

          {(state.status === AppStatus.UPLOADING || state.status === AppStatus.PROCESSING) && (
            <div className="space-y-4">
              <div className="flex justify-between items-center px-1">
                <span className="text-cyan-400 text-sm font-bold flex items-center gap-2">
                  <i className="fas fa-circle-notch animate-spin"></i>
                  {state.message}
                </span>
                <span className="text-slate-500 text-xs font-mono">{state.progress}%</span>
              </div>
              <div className="w-full bg-slate-900 rounded-full h-1.5">
                <div className="bg-cyan-500 h-1.5 rounded-full transition-all duration-700" style={{ width: `${state.progress}%` }}></div>
              </div>
            </div>
          )}

          {state.status === AppStatus.ERROR && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-5">
              <div className="flex items-start gap-4">
                <div className="bg-red-500/20 p-2 rounded-lg">
                  <i className="fas fa-bug text-red-500"></i>
                </div>
                <div className="flex-1">
                  <h4 className="text-red-400 font-bold text-sm">Processing Error</h4>
                  <p className="text-slate-400 text-xs mt-1 leading-relaxed">{state.error}</p>
                </div>
              </div>
              <button onClick={reset} className="mt-4 w-full py-2 bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold rounded-lg transition-colors">
                TRY AGAIN
              </button>
            </div>
          )}

          {state.status === AppStatus.COMPLETED && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-5 mb-6 flex items-center gap-4">
                <div className="bg-emerald-500/20 p-2 rounded-lg">
                  <i className="fas fa-check text-emerald-500"></i>
                </div>
                <div>
                  <h4 className="text-emerald-400 font-bold text-sm">Subtitles Ready</h4>
                  <p className="text-slate-500 text-xs">{segments.length} segments processed</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
                <DownloadBtn label="English" sub="SRT" onClick={() => handleDownload('EN')} icon="fa-language" />
                <DownloadBtn label="Chinese" sub="SRT" onClick={() => handleDownload('CN')} icon="fa-font" />
                <DownloadBtn label="Bilingual" sub="COMBO" onClick={() => handleDownload('BILINGUAL')} highlight icon="fa-layer-group" />
              </div>

              <div className="border-t border-slate-700/50 pt-6">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-sm font-black text-slate-400 uppercase tracking-widest">Live Preview</h3>
                  <button onClick={reset} className="text-[10px] font-bold text-slate-500 hover:text-white uppercase tracking-tighter">Clear All</button>
                </div>
                <div className="max-h-72 overflow-y-auto custom-scrollbar space-y-3 pr-2">
                  {segments.map((s, idx) => (
                    <div key={idx} className="bg-slate-900/40 border border-slate-700/50 rounded-xl p-4 hover:border-slate-600 transition-colors">
                      <div className="text-[10px] font-mono text-cyan-500/70 mb-2">{s.startTime} → {s.endTime}</div>
                      <div className="text-sm text-slate-100 mb-1">{s.english}</div>
                      <div className="text-sm text-slate-400">{s.chinese}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

const DownloadBtn: React.FC<{ label: string; sub: string; icon: string; highlight?: boolean; onClick: () => void }> = ({ label, sub, icon, highlight, onClick }) => (
  <button
    onClick={onClick}
    className={`p-4 rounded-xl flex flex-col items-center gap-1 transition-all group ${
      highlight ? 'bg-cyan-600 hover:bg-cyan-500 text-white' : 'bg-slate-900/50 hover:bg-slate-700 text-slate-300'
    }`}
  >
    <i className={`fas ${icon} text-lg mb-1 group-hover:scale-110 transition-transform`}></i>
    <span className="text-xs font-black uppercase tracking-tighter">{label}</span>
    <span className="text-[9px] opacity-60 font-mono">{sub}</span>
  </button>
);

export default App;
