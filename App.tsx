
import React, { useState, useCallback } from 'react';
import { AppStatus, ProcessingState, SubtitleSegment } from './types';
import { processVideoWithGemini } from './services/geminiService';
import { generateSRT, downloadFile } from './utils/srtUtils';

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
      if (selectedFile.size > 5 * 1024 * 1024 * 1024) {
        setState(prev => ({ ...prev, status: AppStatus.ERROR, error: 'File size exceeds 5GB limit.' }));
        return;
      }
      setFile(selectedFile);
      setYoutubeUrl('');
      setState({ status: AppStatus.IDLE, progress: 0, message: `Selected: ${selectedFile.name}` });
    }
  };

  const convertToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const result = reader.result as string;
        const base64 = result.split(',')[1];
        resolve(base64);
      };
      reader.onerror = (error) => reject(error);
    });
  };

  const startProcessing = async () => {
    if (!file && !youtubeUrl) {
      setState(prev => ({ ...prev, status: AppStatus.ERROR, error: 'Please select a file or enter a YouTube URL.' }));
      return;
    }

    try {
      setState({ status: AppStatus.UPLOADING, progress: 10, message: 'Preparing video data...' });

      let base64Data = '';
      let mimeType = 'video/mp4';

      if (file) {
        setState(prev => ({ ...prev, message: `Reading local file: ${file.name}...` }));
        base64Data = await convertToBase64(file);
        mimeType = file.type || 'video/mp4';
      } else {
        // In a real browser app, fetching YouTube directly is blocked by CORS.
        // We simulate the workflow or assume a proxy if this were production.
        setState(prev => ({ ...prev, status: AppStatus.ERROR, error: 'YouTube URL processing requires a backend proxy due to CORS restrictions. Please use file upload for this demo.' }));
        return;
      }

      setState({ status: AppStatus.PROCESSING, progress: 40, message: 'AI is transcribing and translating...' });
      
      const results = await processVideoWithGemini(base64Data, mimeType, (msg) => {
        setState(prev => ({ ...prev, message: msg }));
      });

      setSegments(results);
      setState({ status: AppStatus.COMPLETED, progress: 100, message: 'Success! Subtitles generated.' });
    } catch (err: any) {
      setState({ status: AppStatus.ERROR, progress: 0, message: 'Failed', error: err.message });
    }
  };

  const handleDownload = (type: 'EN' | 'CN' | 'BILINGUAL') => {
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
        <h1 className="text-4xl md:text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-indigo-500 mb-2">
          Bilingual Subtitle Pro
        </h1>
        <p className="text-gray-400 text-lg">AI-Powered Video Transcription & Translation</p>
      </header>

      <main className="w-full max-w-3xl bg-slate-800/50 backdrop-blur-md rounded-3xl border border-slate-700 p-6 md:p-10 shadow-2xl">
        {/* Input Selection */}
        <section className="space-y-6">
          <div className="flex flex-col space-y-2">
            <label className="text-sm font-semibold text-gray-300 ml-1">Upload Video (Max 5GB)</label>
            <div className="relative group">
              <input
                type="file"
                accept="video/*"
                onChange={handleFileChange}
                className="hidden"
                id="video-upload"
              />
              <label
                htmlFor="video-upload"
                className={`flex items-center justify-center w-full px-6 py-12 border-2 border-dashed rounded-2xl cursor-pointer transition-all ${
                  file ? 'border-blue-500 bg-blue-500/10' : 'border-slate-600 group-hover:border-blue-400 bg-slate-700/30'
                }`}
              >
                <div className="text-center">
                  <i className={`fas ${file ? 'fa-check-circle text-blue-400' : 'fa-cloud-upload-alt text-slate-400'} text-4xl mb-4`}></i>
                  <p className="text-slate-200 font-medium">
                    {file ? file.name : 'Click to select or drag video file'}
                  </p>
                  <p className="text-slate-500 text-sm mt-1">MP4, MOV, AVI support up to 5GB</p>
                </div>
              </label>
            </div>
          </div>

          <div className="relative flex items-center py-4">
            <div className="flex-grow border-t border-slate-700"></div>
            <span className="flex-shrink mx-4 text-slate-500 text-sm font-bold uppercase">OR</span>
            <div className="flex-grow border-t border-slate-700"></div>
          </div>

          <div className="flex flex-col space-y-2">
            <label className="text-sm font-semibold text-gray-300 ml-1">YouTube URL</label>
            <div className="relative">
              <input
                type="text"
                placeholder="https://www.youtube.com/watch?v=..."
                value={youtubeUrl}
                onChange={(e) => {
                  setYoutubeUrl(e.target.value);
                  setFile(null);
                }}
                className="w-full bg-slate-700/50 border border-slate-600 rounded-xl py-3 px-12 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
              />
              <i className="fab fa-youtube absolute left-4 top-1/2 -translate-y-1/2 text-red-500 text-xl"></i>
            </div>
          </div>
        </section>

        {/* Action Button */}
        <section className="mt-10">
          {state.status === AppStatus.IDLE && (
            <button
              onClick={startProcessing}
              disabled={!file && !youtubeUrl}
              className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-4 rounded-xl shadow-lg shadow-blue-900/20 transition-all flex items-center justify-center gap-2"
            >
              <i className="fas fa-magic"></i>
              Generate Subtitles
            </button>
          )}

          {/* Progress / Status */}
          {(state.status === AppStatus.UPLOADING || state.status === AppStatus.PROCESSING) && (
            <div className="space-y-4">
              <div className="flex justify-between text-sm font-medium">
                <span className="text-blue-400 animate-pulse">{state.message}</span>
                <span className="text-slate-400">{state.progress}%</span>
              </div>
              <div className="w-full bg-slate-700 rounded-full h-2.5 overflow-hidden">
                <div
                  className="bg-blue-500 h-2.5 rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${state.progress}%` }}
                ></div>
              </div>
              <p className="text-xs text-slate-500 text-center italic">
                Large files may take several minutes to process.
              </p>
            </div>
          )}

          {state.status === AppStatus.ERROR && (
            <div className="bg-red-500/10 border border-red-500/50 rounded-xl p-4 text-red-400 flex items-start gap-3">
              <i className="fas fa-exclamation-circle mt-1"></i>
              <div className="flex-1">
                <p className="font-bold">Error Occurred</p>
                <p className="text-sm opacity-90">{state.error}</p>
                <button
                  onClick={reset}
                  className="mt-3 text-xs font-bold uppercase tracking-wider bg-red-500 text-white px-3 py-1 rounded hover:bg-red-600 transition-colors"
                >
                  Try Again
                </button>
              </div>
            </div>
          )}

          {state.status === AppStatus.COMPLETED && (
            <div className="space-y-6">
              <div className="bg-green-500/10 border border-green-500/50 rounded-xl p-4 text-green-400 flex items-center gap-3">
                <i className="fas fa-check-circle"></i>
                <p className="font-medium">Success! {segments.length} segments identified.</p>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <DownloadButton
                  label="English SRT"
                  icon="fa-language"
                  color="bg-slate-700"
                  onClick={() => handleDownload('EN')}
                />
                <DownloadButton
                  label="Chinese SRT"
                  icon="fa-font"
                  color="bg-slate-700"
                  onClick={() => handleDownload('CN')}
                />
                <DownloadButton
                  label="Bilingual SRT"
                  icon="fa-object-group"
                  color="bg-blue-600"
                  onClick={() => handleDownload('BILINGUAL')}
                />
              </div>

              <button
                onClick={reset}
                className="w-full border border-slate-600 text-slate-400 hover:text-white hover:bg-slate-700 font-bold py-3 rounded-xl transition-all"
              >
                Process Another Video
              </button>

              {/* Preview Area */}
              <div className="mt-8 border-t border-slate-700 pt-6">
                <h3 className="text-lg font-bold text-gray-300 mb-4">Transcription Preview</h3>
                <div className="max-h-60 overflow-y-auto custom-scrollbar space-y-4 pr-2">
                  {segments.map((seg) => (
                    <div key={seg.id} className="bg-slate-900/50 rounded-lg p-3 text-sm border border-slate-700">
                      <div className="flex justify-between text-xs text-blue-400 mb-1 font-mono">
                        <span>{seg.startTime}</span>
                        <span>{seg.endTime}</span>
                      </div>
                      <p className="text-slate-100 font-medium">{seg.english}</p>
                      <p className="text-slate-400">{seg.chinese}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </main>

      <footer className="mt-auto py-8 text-slate-500 text-sm">
        &copy; {new Date().getFullYear()} Bilingual Subtitle Pro. Powered by Gemini Flash.
      </footer>
    </div>
  );
};

const DownloadButton: React.FC<{ label: string; icon: string; color: string; onClick: () => void }> = ({
  label,
  icon,
  color,
  onClick
}) => (
  <button
    onClick={onClick}
    className={`${color} hover:brightness-110 text-white p-4 rounded-xl flex flex-col items-center justify-center gap-2 transition-all shadow-lg`}
  >
    <i className={`fas ${icon} text-xl`}></i>
    <span className="text-xs font-bold uppercase tracking-wide">{label}</span>
  </button>
);

export default App;
