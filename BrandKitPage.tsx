import React from 'react';
import { ArrowLeft, Download, Upload } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';

export const BrandKitPage: React.FC = () => {
  const { navigate } = useStore();

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] hover:text-[#111827] mb-3 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Store
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#111827]">
            MULTI MEGA Brand Logo Kit
          </h1>
          <p className="text-sm text-[#6B7280] mt-1">
            Preview your designed MULTI MEGA brand assets, download them to your device, and upload
            them manually in your admin console.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/admin')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white bg-[#FF5A36] hover:bg-[#E04826] cursor-pointer"
        >
          <Upload className="w-4 h-4" /> Open /admin to Upload
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Primary Horizontal Logo */}
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#111827]">
              Primary Horizontal Logo
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Recommended for your website header and footer.
            </p>
          </div>
          <div className="aspect-video w-full rounded-xl border border-[#E5E7EB] bg-white p-4 flex items-center justify-center overflow-hidden">
            <img
              src="/brand/multimega-primary-logo.jpg"
              alt="MULTI MEGA Primary Horizontal Logo"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <a
            href="/brand/multimega-primary-logo.jpg"
            download="multimega-primary-logo.jpg"
            className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-lg bg-[#111827] hover:bg-[#1f2937] text-white text-xs font-semibold transition-colors"
          >
            <Download className="w-4 h-4" /> Download Primary Logo (.jpg)
          </a>
        </div>

        {/* Square Brand Icon / Favicon */}
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#111827]">
              Square Brand Icon / Favicon
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Recommended for your browser tab favicon and social/app icon.
            </p>
          </div>
          <div className="aspect-video w-full rounded-xl border border-[#E5E7EB] bg-white p-4 flex items-center justify-center overflow-hidden">
            <img
              src="/brand/multimega-icon-favicon.jpg"
              alt="MULTI MEGA Square Icon Mark"
              referrerPolicy="no-referrer"
              className="h-full w-auto max-h-full object-contain"
            />
          </div>
          <a
            href="/brand/multimega-icon-favicon.jpg"
            download="multimega-icon-favicon.jpg"
            className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] hover:bg-[#E5E7EB]/60 text-[#111827] text-xs font-semibold transition-colors"
          >
            <Download className="w-4 h-4" /> Download Square Icon / Favicon (.jpg)
          </a>
        </div>
      </div>
    </div>
  );
};
