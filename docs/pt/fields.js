/* Shared display-field and category definitions. */
(function () {
  'use strict';

  window.PT_FIELDS = [
  {
    "id": "name",
    "label": "名称",
    "short": "名称",
    "unit": "",
    "description": "元素的中文名称。"
  },
  {
    "id": "nameEn",
    "label": "英文名称",
    "short": "英文",
    "unit": "",
    "description": "元素的英文名称。"
  },
  {
    "id": "mass",
    "label": "相对原子质量",
    "short": "质量",
    "unit": "g/mol",
    "description": "IUPAC/CIAAW 标准原子量，单位 g/mol；无标准原子量时显示最长寿同位素质量数。"
  },
  {
    "id": "valence",
    "label": "价层电子",
    "short": "价层",
    "unit": "",
    "description": "价层电子排布；能层序数与能级同字号，电子数小字号标在右上方。"
  },
  {
    "id": "oxidationStates",
    "label": "常见价态",
    "short": "价态",
    "unit": "",
    "description": "常见氧化态；金色标出最常见价态。"
  },
  {
    "id": "electronegativity",
    "label": "电负性",
    "short": "电负性",
    "unit": "Pauling",
    "description": "Pauling 电负性，无量纲。"
  },
  {
    "id": "ionizationEnergy",
    "label": "电离势",
    "short": "电离势",
    "unit": "eV",
    "description": "第一电离能，eV。"
  },
  {
    "id": "atomicRadius",
    "label": "原子半径",
    "short": "原子半径",
    "unit": "pm",
    "description": "经验原子半径（Slater 1964）。"
  },
  {
    "id": "covalentRadius",
    "label": "共价半径",
    "short": "共价",
    "unit": "pm",
    "description": "单键共价半径（Cordero 2008）。"
  },
  {
    "id": "vdwRadius",
    "label": "范德华半径",
    "short": "范德华",
    "unit": "pm",
    "description": "范德华半径文献综合值。"
  },
  {
    "id": "density",
    "label": "密度",
    "short": "密度",
    "unit": "g/cm³ / 气体 g/m³",
    "description": "固体、液体使用 g/cm³；气体换算为 g/m³。"
  },
  {
    "id": "meltingPoint",
    "label": "熔点",
    "short": "熔点",
    "unit": "°C",
    "description": "熔点，摄氏度。"
  },
  {
    "id": "boilingPoint",
    "label": "沸点",
    "short": "沸点",
    "unit": "°C",
    "description": "沸点，摄氏度。"
  },
  {
    "id": "thermalConductivity",
    "label": "导热系数",
    "short": "导热",
    "unit": "W/(m·K)",
    "description": "室温附近导热系数。"
  },
  {
    "id": "mohs",
    "label": "莫氏硬度",
    "short": "莫氏",
    "unit": "",
    "description": "莫氏硬度。"
  },
  {
    "id": "crystalStructure",
    "label": "晶体结构",
    "short": "晶体",
    "unit": "",
    "description": "常压下的晶体结构。"
  },
  {
    "id": "latticeConstant",
    "label": "晶格常数",
    "short": "晶格",
    "unit": "Å",
    "description": "常压、室温附近的晶格常数，Å。"
  },
  {
    "id": "discovered",
    "label": "发现年份",
    "short": "发现",
    "unit": "",
    "description": "发现年份；古代已知元素记为“古代已知”。"
  },
  {
    "id": "discoverer",
    "label": "发现者",
    "short": "发现者",
    "unit": "",
    "description": "发现者或发现机构；可切换英文、中文、双语或关闭；格内不省略，较长时缩小字号并换行。"
  },
  {
    "id": "emissionSpectrum",
    "label": "发射光谱",
    "short": "光谱",
    "unit": "",
    "description": "可见光发射光谱；1024×128 矩形透明图，固定完整波长范围、仅保留亮线，谱线略微加粗。"
  }
];

  window.PT_DEFAULT_FIELDS = ['name', 'mass', 'valence', 'electronegativity'];

  window.PT_CATEGORIES = {
    alkali: { label: '碱金属', en: 'Alkali metal', color: '#c2410c' },
    alkaline: { label: '碱土金属', en: 'Alkaline earth', color: '#a16207' },
    transition: { label: '过渡金属', en: 'Transition metal', color: '#2563eb' },
    'post-transition': { label: '后过渡金属', en: 'Post-transition', color: '#7c3aed' },
    metalloid: { label: '类金属', en: 'Metalloid', color: '#15803d' },
    nonmetal: { label: '非金属', en: 'Nonmetal', color: '#0d7c96' },
    halogen: { label: '卤素', en: 'Halogen', color: '#e11d48' },
    noble: { label: '稀有气体', en: 'Noble gas', color: '#9333ea' },
    lanthanide: { label: '镧系', en: 'Lanthanide', color: '#db2777' },
    actinide: { label: '锕系', en: 'Actinide', color: '#587e10' },
    unknown: { label: '性质未知', en: 'Unknown', color: '#64748b' },
  };

  window.PT_PALETTES = {
    standard: {
      label: '标准',
      colors: {
        alkali: '#c2410c', alkaline: '#a16207', transition: '#2563eb',
        'post-transition': '#7c3aed', metalloid: '#15803d', nonmetal: '#0d7c96',
        halogen: '#e11d48', noble: '#9333ea', lanthanide: '#db2777',
        actinide: '#587e10', unknown: '#64748b',
      },
    },
    classic: {
      label: '经典',
      colors: {
        alkali: '#a4480a', alkaline: '#b4470e', transition: '#1d4ed8',
        'post-transition': '#6d28d9', metalloid: '#047857', nonmetal: '#0e7490',
        halogen: '#be123c', noble: '#7e22ce', lanthanide: '#be185d',
        actinide: '#4d7c0f', unknown: '#475569',
      },
    },
    ocean: {
      label: '海洋',
      colors: {
        alkali: '#0f766e', alkaline: '#0e7490', transition: '#1d4ed8',
        'post-transition': '#4338ca', metalloid: '#047857', nonmetal: '#0369a1',
        halogen: '#be123c', noble: '#6d28d9', lanthanide: '#9d174d',
        actinide: '#3f6212', unknown: '#475569',
      },
    },
    spectrum: {
      label: '彩虹',
      colors: {
        alkali: '#b91c1c', alkaline: '#9a3412', transition: '#a16207',
        'post-transition': '#4d7c0f', metalloid: '#047857', nonmetal: '#0f766e',
        halogen: '#0369a1', noble: '#1d4ed8', lanthanide: '#6d28d9',
        actinide: '#a21caf', unknown: '#475569',
      },
    },
  };

  window.PT_PHASE_LABELS = {
    固态: '固态',
    液态: '液态',
    气态: '气态',
  };
})();
