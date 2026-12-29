import type { AppLocale } from '@/i18n/routing';
import { LiveShore } from './live-shore';
import './shoreline.css';

// An inline print, so the browser sees the visitor's actual motion preference.
// Animate the water separately so the shoreline stays still.
function ShoreInks() {
  return (
    <defs>
      <linearGradient id="yumi-ocean" x2="0" y2="1">
        <stop stopColor="#247677" />
        <stop offset=".18" stopColor="#39958e" />
        <stop offset=".45" stopColor="#60b6a6" />
        <stop offset=".77" stopColor="#a5d6be" />
        <stop offset="1" stopColor="#f0d9ad" />
      </linearGradient>
      <linearGradient id="yumi-glaze" x2="0" y2="1">
        <stop stopColor="#f8dfb4" />
        <stop offset=".42" stopColor="#f1c18a" />
        <stop offset="1" stopColor="#faedd5" />
      </linearGradient>
      <linearGradient id="yumi-tide" x1=".3" y1="0" x2=".4" y2=".94">
        <stop stopColor="#128980" stopOpacity="0" />
        <stop offset=".49" stopColor="#3da59b" stopOpacity=".56" />
        <stop offset="1" stopColor="#b3deca" />
      </linearGradient>
      <linearGradient id="yumi-wall" x1=".46" y1=".08" x2=".37" y2=".89">
        <stop stopColor="#9bdcba" />
        <stop offset=".17" stopColor="#4ec1a9" />
        <stop offset=".51" stopColor="#178e88" />
        <stop offset=".77" stopColor="#096465" />
        <stop offset="1" stopColor="#48a898" />
      </linearGradient>
      <linearGradient id="yumi-bay" x2=".86" y2=".2">
        <stop stopColor="#255955" />
        <stop offset="1" stopColor="#94afa0" />
      </linearGradient>
      <radialGradient id="yumi-glare">
        <stop stopColor="#ffe39d" />
        <stop offset=".33" stopColor="#ffe6b5" stopOpacity=".82" />
        <stop offset="1" stopColor="#ffd591" stopOpacity="0" />
      </radialGradient>
      <pattern id="yumi-ripples" patternUnits="userSpaceOnUse" width="181" height="21">
        <path d="M3 2h31l9 1-12 1H2zm55 7 72 1-40 2H53zm70-4 31-2 13 1-24 2zm-106 12 17-2 42 1-28 1zm104-2h31l-7 1h-22z" fill="#fffcdf" />
        <path d="M6 9h19l-2 1H3zm82 10 29-2 14 1-23 2zm63-10h28l-2 2h-16z" fill="#164e52" />
      </pattern>
      <pattern id="yumi-lace" patternUnits="userSpaceOnUse" width="93" height="29" patternTransform="skewX(-30)">
        <path fill="#fffdf0" fillRule="evenodd" d="M0 10q5-8 13-5 7-7 17-3l8 1q4 5 20 2 11-3 19 2t16-2v9l-9 1q-11-8-26 0-9 3-20-3T19 15L0 20Zm6 1q11-7 13-2 0 4-13 2Zm18-6q8-3 9 2l-5 2-6-2Zm16 4q11-2 15 2l-7 2Zm22-1q5-4 9 0l-1 2h-7Zm-44 13q5-7 12-4 3 2 13 1 7 0 21 6l6 1q-10 1-26-3-12 1-18 6l-11-3Zm5 1 8-1-4 4Zm51-1 9-3 6 2-14 3Z" />
        <path stroke="#fffbe1" strokeWidth="1.25" strokeLinecap="round" d="M3 25h1m37 1h3M28 12h1m51-7h4M57 19h2m-4-17h1M8 3h2" />
      </pattern>
      <pattern id="yumi-speck" patternUnits="userSpaceOnUse" width="121" height="45">
        <path d="M7 15h.5m33 21h1m68-13h2M63 7h1M91 40h.2M30 8h.5M85 18h1M18 28h1" stroke="#af633a" strokeOpacity=".35" strokeWidth="1.5" strokeLinecap="round" />
        <path d="m6 19 1-1m41 5 3-1m8 18h2m13-26h1m40 27h2M20 4h2m69 22h3" stroke="#fffddf" strokeWidth="1.7" strokeLinecap="round" />
      </pattern>
      <path id="yumi-tern" d="M0 0Q12-3 19 5 28-7 42-6 30-4 20 9l-2 1Q10 1 0 0Z" />
    </defs>
  );
}

function Sunrise() {
  return (
    <>
      <g fill="#d98b56" opacity=".35">
        <path d="M0 78q40 5 93-1c49-7 54 3 124 3l109 5-140-1-45 3-141-1ZM299 73l123-3 67 3h-95l-18 2Zm142 22 143-3 42 3Zm386-39 123-1 73 5H906l-15-2Zm157 12 55-3 91 4h-68Zm176 16 86-3 41 3 153-6v8Z" />
      </g>
      <path fill="#fff7dc" d="M365 91q40-11 62-5l97 1 55-1 95 2-48 2-101-1-52 3Zm353-17 56-2 89 3-73 2Zm-87 26 49-2 111 2-55 3-55-2ZM51 66l84 2 68-3 16 3 47 1-215 2Z" />
      <g fill="#174b48" className="surf-terns">
        <use href="#yumi-tern" transform="translate(548 44) rotate(-8) scale(.77)" />
        <use href="#yumi-tern" transform="translate(511 62) rotate(9) scale(.46)" />
        <use href="#yumi-tern" transform="translate(571 76) rotate(-6) scale(.36)" />
      </g>
      <g className="surf-headlands">
        <path fill="#d39965" opacity=".64" d="M181 118 248 98l35-5 31-12 15 2 14-4 22 4 24 11 24 1 45 13 36-3 37 10 100 3Zm592 0 41-11 21-1 18-7 26-3 15-7 26 5 15-4 62 25 76 4Z" />
        <path fill="#8ba69b" d="m0 64 96 8 84-10 35-15 16 4 24 16 17 4 27 15 32 4 33 8 33-5 33 7 43 13 65 2 43 6H0Zm839 57 63-11 35-14 23-5 35-14 22-1 23-12 26 5 36-11 24 3 59 24 51-3 98-31 106 3v69Z" />
        <path fill="#fff1c0" opacity=".62" d="m209 52 6-5 16 4 24 16 17 4 27 15-37-10 9 7-32-15 8 12zm158 50 29-9 34 7 29 9-38-6-17 1 4-2-14-2z" />
        <path fill="url(#yumi-bay)" d="m0 59 34 6 20 11 16-4 20 3 37 18 43-10 44 12 28-5 44 12 27 3 28 8 26-1 48 5 5 4H0Z" />
        <path fill="#285956" d="M0 84q25-14 57 7l24 1 16 5 23-1 19 6 23-2 64 11 20 6 20 2H0Zm1040 34q87-9 115-25l26-1 34-7 16-9 13 3 21-9 28 4 21-11 26-1 26-16 43-19 31-2v99Z" />
        <path fill="#193e3c" d="M0 84q18-8 42 13l50 7 45 14-137 4Zm1213 35 19-6 49-2 43-17 23-3 38-23 30-4 25-9v68Z" />
      </g>
      <path fill="#ffe4a6" d="M0 117h1440v3H0Z" />
    </>
  );
}

function Glints() {
  return (
    <>
      <path fill="url(#yumi-ocean)" d="M0 118H1440V281H0Z" />
      <path fill="url(#yumi-ripples)" opacity=".31" d="M0 119H1440v94H0Z" />
      <ellipse fill="url(#yumi-glare)" cx="697" cy="129" rx="236" ry="86" />
      <g className="surf-glitter">
        <path fill="#fff6ce" d="M520 118h336l-24 3H557Zm97 6h112l-13 2h-92zm45 6h90l-23 2h-90zm-46 9 104-4 56 2-96 3zm8 7 48-3 46 2-39 2zm100-3h73l-5 2-71 1Zm-164 10 73-2 47 2-66 2zm33 8 107-4 83 4-151 3Zm48 8h111l-12 3-79 1zm31 11 83-3 17 3-60 4zm-112-7 51-2 44 2-56 2Z" />
        <path fill="#ffdda0" d="M530 124h80l-5 1h-70zm187 2h45l-8 2h-31zm80 7h47l-10 1h-30zm-231-1 52-1-26 4h-27zm-51 15h46l-19 3h-45zm167 4h126l-29 2h-68zm-16 38 71-3 14 3-65 4Z" />
      </g>
      <path fill="#236e6e" opacity=".8" d="M0 132q173-7 238 8t134 2q47-8 102-3l43 4q-91-1-124 8-117 15-258-2L0 157Zm804 15q114-25 243-5t393-25v40q-102-5-238 2-103 7-216-14-61-9-182 2Z" />
      <path fill="#fffdde" opacity=".83" d="M0 130q99-3 173 4l-64-2-12 2-97-1Zm184 5 36 1 16 3 9-1 5 3q83 8 140-1-32 9-108 7l-48-5zm237 6q60-10 116-3l-93 3Zm359 1 57-6 66 2-49 1-36 4Z" />
    </>
  );
}

function Breaker() {
  return (
    <g data-breaker="" className="surf-breaker">
      <path fill="url(#yumi-wall)" d="M674 207c77-7 133-32 212-47q30-20-25-37c74-59 193-31 285 3 116 39 263-13 478-4v141H690Z" />
      <path fill="#10676b" d="M721 203q91-12 158-59l-21-14 37-14q96 2 124 83-31-35-61-39 34 21 44 47-86-43-195 0Z" />
      <path fill="#0c5357" d="M880 147q72-2 103 56-18-20-47-20l19 19q-72-12-131 12-67 5-92-7 93-17 148-60Z" />
      <g fill="none" strokeLinecap="round">
        <path stroke="#b4f3c3" strokeWidth="2.2" d="M944 104q66 6 107 80m-82-76q57 5 106 72m-42-66q80 22 120 67m78-21 65-3 44-8m-48 18q76-16 130-15" />
        <path stroke="#d8f9c7" opacity=".76" d="M973 100q80 22 117 84m-91-77q60 15 112 80m-87-73q60 17 101 66m-110-74q67 16 132 54m-66-37 40 18 44 24m-64-33 43 15 28 20m-16-13 39 14 33 8m-15-11 31 3 44 1m-104 9 28 7 47 1m-119-35 24 3 47 17" />
        <path stroke="#186864" strokeWidth="2" d="M958 123q55 32 63 67m-24-44q30 28 37 46m-27-58q57 51 50 67m-13-51 37 37m15-27 45 28 45 8m25 0q51 0 97-9t124-7" />
      </g>
      <path fill="#74ceaf" d="M668 214q103-6 160-32t35-51q-21-15-66-9 92-62 193-23 41 7 95 28-83-21-108-21l-53 2q50 14 75 59-68-64-107-15-9 15-2 33l-8-9-6 14q-99 31-208 24Z" />
      <path fill="#d0f2d8" d="M764 139c48-35 119-75 210-45l85 24q-118-38-161-9 33 16 9 43l-10 13-3 13-14 1-9 11q-33 15-105 18 30-18 98-40l12-10c45-55-11-41-52-38l-24 13Z" />
      <g data-froth="" className="surf-lip">
        <path fill="#fffdee" d="M747 143q19-8 28-21l14-4 7-8 18-5q9-15 28-13 11-14 29-7 7-9 19-5l13-3 14 6 16-2 10 5 11-1 7 4 15 1q18 2 26 8l29 4 14 8 25 5 14 9 18 2 14 9 19 3 11 5 20 1 10 4 24-1 22 3 36-3-31 7-31-1-21 3-30-9-28-3-10-5-20-4-13-8-20-4-12-9-12-1-16-7-14 1-16-6-10 2-12-5-34 1-13 4-12 1-10 5q35-2 31 24-1 11-13 18l3-8q2-14-17-17l10 10-7 17q-4-14-12-13l3 6-8 10q11-19-16-21l7 8q-18-12-26-7l-10 7-11-1-11 8-6-5-14 7-30 6 25-14Z" />
        <path fill="#fffbe0" d="M740 142q38-39 92-45-51 15-66 36Zm108-58q15-20 49-14l-24 4Zm71-10q46-6 79 15-42-16-79-15Zm102 17q79 18 115 43-57-24-115-43Z" />
        <path fill="url(#yumi-lace)" d="M704 170q66-27 96-65l90-25 18 25-57 9 42 19-5 14-22 2-34-15-48 19-42 9Zm324-51 111 18 97 9 34-1-29 14-42-1-53-5-54-14Zm-202 57 23-12 21-3-20 14-21 9Z" />
      </g>
      <g fill="#fffced" className="surf-spray">
        <path d="M785 111q-15-21-41-18 31-9 41 18Zm22-14q-16-22-40-24 23-4 40 24Zm21-8q-3-15-25-26 21-1 25 26Zm17-14q-4-16-18-20 17-1 18 20Zm21-6q26-25 59-7-37-11-59 7Z" />
        <path stroke="#fffbdf" strokeWidth="4" strokeLinecap="round" d="M748 90h1m-13 14h1m59-35h1m-33 14h2m58-20h2m26-7h1m-88 56h1m-29 8h2m117-67h1m23 2h2m24 4h2m43 18h2m51 15h2" />
        <path stroke="#fffdec" strokeWidth="2" strokeLinecap="round" d="M721 105h2m28-25h1m30-19h1m24-5h1m-6-8h1m59-11h1m24 2h2m32 9h2m41 18h1m-214 42h1m-33 16h1m-23 7h1m-31-5h1m137 19h2m13-5h2m33 5h3m24 16h3" />
      </g>
      <path fill="#0b6160" opacity=".7" d="M823 206q109-24 187-5 94 29 227 2-72 23-164 17t-250-14Z" />
      <path fill="#abe8c6" d="M978 216q44-27 111-14l79 2 90-18 50-2q-130 26-150 29h-86Z" />
    </g>
  );
}

function Wash() {
  return (
    <>
      <path fill="url(#yumi-glaze)" d="M0 221H1440V340H0Z" />
      <path fill="url(#yumi-speck)" d="M0 226H1440V340H0Z" />
      <path fill="#e9b684" d="M0 288q115 3 219 20t221-2q89-15 224 4t236 1q114-29 258-15t282-18v-43H0Z" />
      <path fill="#fff6d8" opacity=".81" d="M0 281q129 2 225 22t240-1q93-15 199 3t247-2q119-26 275-14t254-24v-13q-131 39-251 31t-274 16q-122 26-244 2t-232 3q-125 15-213-4T0 279Z" />
      <g data-swash="" className="surf-swash">
        <path fill="url(#yumi-tide)" d="M-155 132H1600V226q-78 30-220 18t-255 16q-79 20-157 18t-211 8q-65 12-159-5t-229 4q-98 15-202-8t-322-10Z" />
        <path fill="#89cfb8" d="M-136 195q220-38 365 4 79 23 202 19 92-12 191-8 72 4 152-8t233-17q124 27 239 13t307-16l34 54q-75 34-208 19t-253 11q-58 10-163 11-158 0-212 14-65 10-158-4t-213 4q-102 17-215-6t-275-12Z" />
        <path fill="#48998f" opacity=".52" d="M-95 197q105-14 289 22t393 7q95-11 187 0t132-14q123-12 263-2t309-12q-61 23-208 30t-237-3q-93-7-173 11t-228 7q-74-8-210 8t-270-12Q81 215-95 235Z" />
        <path fill="#bce6ca" d="M-69 232q43-17 98-11t140 25q154 27 270 7t186-11q159 23 293-4t226-13q94 12 241-6t186-5v15q-97-11-177 8t-214 1q-167-14-261 10t-204 11q-125-14-224 4t-253-3Q94 227-69 245Z" />
        <path fill="url(#yumi-lace)" d="M-100 226q179-9 286 29t280 1q72-11 173-3t184 2q54-13 150-9l134-20 91 8q132 0 298-29v34q-130 11-268 7t-290 26q-184-7-199 11l-80 7-169-5-33-8-182 17-68-6-97-3-122-18-104 7Z" />
        <path fill="#fff9de" d="M-85 265q109-11 181 4l80 13 64 2 21 6q38 4 89-3l18-5 57-7 66-2 98 9 35 7 40 1q38 5 94-7l27-6 95-2 30-6 41-1 57-4 68-12 57-5 40-6 36 6q81-9 144-6l59-9 73-5 66 9v13q-90-11-130-7l-29 6-30-2-31 4-121 6-32-3-32 6-69 4-34 8-39 3-19 5-63 1-31 5-78-1-25 5-58 3-40 8-50-2-62-9-52-2-54-7-22 3-74 3-43 10-43 1-27 5-39-6-54-4-73-14q-46-10-101-8l-68 7Z" />
        <path fill="none" stroke="#fffdee" strokeWidth="2" strokeLinecap="round" d="M0 282q59-9 129 3t126 17m18 4q48 7 136-10t180-3l41 9m-136-16 68 6m66 11q53 16 106 5l78-12m18-3 96-3 58-6m32-3q134-30 219-19l66-6m-358 1q80-1 144-17l60-8m-968 35q39 13 101 8l89-9" />
        <path fill="#fffce7" d="m390 304 37-8 32-1-33 4-25 6zm103-12 34 1 13 4-34-2zm250 22 41-9 46-4-40 7zm90-11 48-6 16 1-16 2zm307-27 51-8 36-1-10 2-37 2z" />
      </g>
      <g className="surf-whitewater">
        <path fill="#e4f9dc" d="M-80 172q85 5 149 24 54-9 94 17l21-1 55 10 112-2 46 5 32-6q60 12 82 4 51 3 120-16 40 9 60-4l53-6 48-13 21-3 27-7 35 9 29-5 10 4q14-5 30-1l22 9 27 1 24 9q50 2 93 9l68-5 56-10q38 2 90-4l75-10 119-15v38q-145-13-198 12-65 3-122 3t-144 10q-94-10-187-3t-210 11q-73-4-151 9t-179-6q-89 12-213-9T-80 211Z" />
        <path fill="#fffef0" d="M492 224q41-5 74-18 24-8 46-4l12-6 22 5 18-9 9 3 16-4 27-1 19-14 15 3 24-16 12 1 7-8 17 8 12-5 11 6 14-6 18 7q21-2 29 11l17-2 23 7 23-1 24 13 53 10q-51 4-110-4l-42-11 12 9-43-4-31 6-35 2 20-8-35 3-60 17-25 5-56-2Z" />
        <path fill="url(#yumi-lace)" d="M-60 169q129 5 182 22t221 19l82 6 183-16 98-14 103-23q41-10 97 15l67 7q50 23 99 20l111-9 104-7 181-29 32 44q-73-11-176 15l-47-4-181 13-86 2-68-10-57-8-64 10q-89 18-170 14l-78 11-140-7-26 5-103-14-46 1-32-14q-88 5-192-10Z" />
        <path fill="#399287" opacity=".62" d="M18 201q47-3 79 9l-32-1-15-4zm171 22 64 3 89-4-66 8-40-1zm312 16 130-24 45 1-78 9zm187-26 67-18 17 1-25 8zm100-6 54-10 45 5-54 5-15 6zm92 4 42-6 55 6-42 1-32 5zm172 9 83-8 13 1-40 7z" />
      </g>
    </>
  );
}

export function Shoreline({ locale }: { locale: AppLocale }) {
  return (
    <div className="surf" data-shoreline="">
      <input type="checkbox" role="switch" defaultChecked data-wave-pause=""
        aria-label={locale === 'vi' ? 'Chuyển động của sóng biển' : 'Ocean wave animation'} />
      <span className="surf-control" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 20 20" focusable="false" fill="currentColor">
          <path d="M5 3h3.5v14H5Zm6.5 0H15v14h-3.5Z" />
          <path d="M5 3 17 10 5 17Z" />
        </svg>
      </span>
      <div className="surf-art" aria-hidden="true">
        <span className="surf-sun" data-sun="" />
        <svg viewBox="0 0 1440 340" preserveAspectRatio="none" focusable="false" width="1440" height="340">
          <ShoreInks />
          <Sunrise />
          <Glints />
          <g className="surf-reef">
            <path fill="#278c85" d="M-90 166Q54 111 174 144t171 14q44 11 88 9t140 13q-161 5-267 26t-396-8Z" />
            <path fill="#98d8bb" d="M-60 140q133-29 230 6 91 30 177 11-58 17-133 11-140-27-216-12Z" />
            <path fill="#fffbdf" d="M-40 136q89-17 171-1l16-4 16 5 13-2 13 6 27 5 20-1 16 6q36 8 155 6l-77 5-61-1-17-4-31 6-15-10-15 2-22-7-8 2-45-9-28 2q-71-5-128 9Z" />
            <path fill="url(#yumi-lace)" d="M-40 130q143-10 211 5l69 15 55 2 116 8 104-1 38 8-69-1-121 5-86-10-58 5-32-12-63-7-75-9-89 11Z" />
          </g>
          <Breaker />
          <Wash />
        </svg>
        <LiveShore />
      </div>
    </div>
  );
}
