/**
 * data.js — 内容块字典、组件注册表访问、资源清单与字段描述。
 *
 * 这里是"教师能在左侧面板看到什么、右侧面板能改什么"的唯一来源。
 * 新增内容块只需在 blocks 里加一条，并在 runtime/render-blocks.js 实现同名渲染器。
 */
(function () {
  'use strict';

  var registry = window.EVS_REGISTRY || { components: [] };
  var components = registry.components || [];
  var componentsById = {};
  components.forEach(function (c) {
    componentsById[c.id] = c;
  });

  var IMAGE_WIDTHS = [
    { value: 'inset', label: '正文宽度' },
    { value: 'wide', label: '通栏' },
    { value: 'full', label: '全宽（满屏）' },
    { value: 'bleed', label: '特宽（满屏）' },
  ];

  var ICON_OPTIONS = [
    { value: 'camera', label: '相机' },
    { value: 'pixel', label: '像素' },
    { value: 'detect', label: '检测' },
    { value: 'measure', label: '测量' },
    { value: 'reconstruct', label: '重建' },
    { value: 'monitor', label: '监测' },
    { value: 'maintain', label: '运维' },
    { value: 'ai', label: 'AI' },
    { value: 'twin', label: '孪生' },
    { value: 'map', label: '地图' },
    { value: 'light', label: '提示' },
    { value: 'target', label: '靶标' },
    { value: 'book', label: '阅读' },
  ];

  function defaultImage() {
    var first = (window.EVS_ASSETS || [])[0];
    return first ? first.path : 'assets/img/hero-site.svg';
  }

  var blocks = [
    {
      type: 'heading',
      label: '标题',
      glyph: 'H',
      category: '文本',
      hint: '小节标题，会进入页面内目录',
      create: function () {
        return { level: 2, text: '新的小节标题' };
      },
      fields: [
        { key: 'text', type: 'textarea', label: '标题文字', rows: 2 },
        {
          key: 'level',
          type: 'select',
          label: '标题层级',
          options: [
            { value: 2, label: '二级标题（小节）' },
            { value: 3, label: '三级标题' },
            { value: 4, label: '四级标题' },
          ],
        },
      ],
    },
    {
      type: 'paragraph',
      label: '正文',
      glyph: '¶',
      category: '文本',
      hint: '普通段落',
      create: function () {
        return { text: '在这里输入正文。可以用 **粗体**、*斜体*、`代码`、[链接](https://example.com) 和 $y′=f·h/Z$ 这样的行内公式。' };
      },
      fields: [
        {
          key: 'text',
          type: 'textarea',
          label: '正文内容',
          rows: 7,
          hint: '支持 **粗体**、*斜体*、`代码`、[文字](链接)、$行内公式$；空行分段请另起一个正文块。',
        },
      ],
    },
    {
      type: 'quote',
      label: '引用',
      glyph: '”',
      category: '文本',
      hint: '引文或关键结论',
      create: function () {
        return { text: '把一句关键的判断放在这里。', cite: '—— 出处' };
      },
      fields: [
        { key: 'text', type: 'textarea', label: '引用内容', rows: 4 },
        { key: 'cite', type: 'text', label: '出处（可留空）' },
      ],
    },
    {
      type: 'list',
      label: '列表',
      glyph: '•',
      category: '文本',
      hint: '有序或无序列表',
      create: function () {
        return { ordered: false, items: ['第一条要点', '第二条要点', '第三条要点'] };
      },
      fields: [
        { key: 'ordered', type: 'boolean', label: '使用有序序号（1. 2. 3.）' },
        { key: 'items', type: 'lines', label: '列表项', hint: '一行一项' },
      ],
    },
    {
      type: 'divider',
      label: '分隔线',
      glyph: '—',
      category: '文本',
      hint: '视觉分隔',
      create: function () {
        return {};
      },
      fields: [],
    },
    {
      type: 'image',
      label: '图片',
      glyph: '▭',
      category: '媒体',
      hint: '单张图片 + 图注',
      create: function () {
        return { src: defaultImage(), alt: '', caption: '', width: 'inset', align: 'center' };
      },
      fields: [
        { key: 'src', type: 'image', label: '图片' },
        { key: 'alt', type: 'text', label: '替代文字（无障碍必填）' },
        { key: 'caption', type: 'textarea', label: '图注', rows: 2 },
        { key: 'width', type: 'select', label: '宽度', options: IMAGE_WIDTHS },
        {
          key: 'align',
          type: 'select',
          label: '对齐',
          options: [
            { value: 'center', label: '居中' },
            { value: 'left', label: '左对齐' },
          ],
        },
      ],
    },
    {
      type: 'hotspot',
      label: '图片热点',
      glyph: '◎',
      category: '媒体',
      hint: '图片 + 可悬停/点击的动态标注',
      create: function () {
        return {
          src: defaultImage(),
          alt: '',
          width: 'full',
          mode: 'hover',
          autoTour: true,
          caption: '',
          markers: [
            { x: 50, y: 45, title: '标注点 1', text: '写清楚这个位置是什么、为什么重要。' },
            { x: 72, y: 62, title: '标注点 2', text: '拖动圆点可以调整位置。' },
          ],
        };
      },
      fields: [
        { key: 'src', type: 'image', label: '底图' },
        { key: 'alt', type: 'text', label: '替代文字（无障碍必填）' },
        { key: 'caption', type: 'textarea', label: '图注', rows: 2 },
        { key: 'width', type: 'select', label: '宽度', options: IMAGE_WIDTHS },
        {
          key: 'mode',
          type: 'select',
          label: '触发方式',
          options: [
            { value: 'hover', label: '悬停即显示（桌面友好）' },
            { value: 'click', label: '点击才显示（触屏友好）' },
          ],
        },
        { key: 'autoTour', type: 'boolean', label: '显示「自动巡览」按钮（依次播放标注）' },
        {
          key: 'markers',
          type: 'repeater',
          label: '热点标注',
          itemFields: [
            { key: 'x', type: 'number', label: '横向位置 x（%）' },
            { key: 'y', type: 'number', label: '纵向位置 y（%）' },
            { key: 'title', type: 'text', label: '标题' },
            { key: 'text', type: 'textarea', label: '说明', rows: 2 },
          ],
          addLabel: '添加标注点',
          factory: function () {
            return { x: 50, y: 50, title: '新标注点', text: '' };
          },
        },
      ],
    },
    {
      type: 'gallery',
      label: '图片组',
      glyph: '▦',
      category: '媒体',
      hint: '多图并排',
      create: function () {
        var assets = window.EVS_ASSETS || [];
        var pick = function (i) {
          var a = assets[i % Math.max(1, assets.length)];
          return a ? a.path : defaultImage();
        };
        return {
          columns: 2,
          width: 'wide',
          items: [
            { src: pick(1), alt: '', caption: '图 A' },
            { src: pick(2), alt: '', caption: '图 B' },
          ],
          caption: '',
        };
      },
      fields: [
        {
          key: 'columns',
          type: 'select',
          label: '每行张数',
          options: [
            { value: 1, label: '1 张' },
            { value: 2, label: '2 张' },
            { value: 3, label: '3 张' },
            { value: 4, label: '4 张' },
          ],
        },
        {
          key: 'items',
          type: 'repeater',
          label: '图片',
          itemFields: [
            { key: 'src', type: 'image', label: '图片' },
            { key: 'alt', type: 'text', label: '替代文字' },
            { key: 'caption', type: 'text', label: '小图注' },
          ],
          addLabel: '添加图片',
          factory: function () {
            return { src: defaultImage(), alt: '', caption: '' };
          },
        },
        { key: 'caption', type: 'textarea', label: '总图注', rows: 2 },
        { key: 'width', type: 'select', label: '宽度', options: IMAGE_WIDTHS },
      ],
    },
    {
      type: 'video',
      label: '视频',
      glyph: '▶',
      category: '媒体',
      hint: '本地视频或外链',
      create: function () {
        return {
          provider: 'file',
          src: '',
          poster: '',
          title: '',
          caption: '',
          width: 'wide',
        };
      },
      fields: [
        {
          key: 'provider',
          type: 'select',
          label: '视频来源',
          options: [
            { value: 'file', label: '本地视频文件' },
            { value: 'external', label: '外部嵌入地址（iframe）' },
          ],
        },
        {
          key: 'src',
          type: 'text',
          label: '视频地址',
          hint: '本地视频填相对路径（如 assets/media/site-tour.mp4）；外链填 https:// 地址。',
        },
        { key: 'poster', type: 'image', label: '封面图（可留空）' },
        { key: 'title', type: 'text', label: '标题（无障碍）' },
        { key: 'caption', type: 'textarea', label: '图注', rows: 2 },
        { key: 'width', type: 'select', label: '宽度', options: IMAGE_WIDTHS },
      ],
    },
    {
      type: 'formula',
      label: '公式',
      glyph: 'ƒ',
      category: '媒体',
      hint: '独立成行的公式',
      create: function () {
        return { tex: 'y′ = \\frac{f \\cdot h}{Z}', caption: '', number: '' };
      },
      fields: [
        {
          key: 'tex',
          type: 'textarea',
          label: '公式（TeX 子集）',
          rows: 3,
          hint: '支持 \\frac{}{}、^{}、_{}、\\sqrt{}、\\cdot、\\theta 等常用写法，离线渲染。',
        },
        { key: 'number', type: 'text', label: '公式编号', hint: '例如 1，留空则不显示' },
        { key: 'caption', type: 'text', label: '说明' },
      ],
    },
    {
      type: 'callout',
      label: '提示框',
      glyph: '!',
      category: '版式',
      hint: '要点、注意、实验',
      create: function () {
        return { variant: 'tip', title: '观察重点', text: '在这里写明本次实验要观察的现象。' };
      },
      fields: [
        {
          key: 'variant',
          type: 'select',
          label: '类型',
          options: [
            { value: 'info', label: '说明（蓝）' },
            { value: 'tip', label: '技巧/观察（青）' },
            { value: 'warn', label: '注意（橙）' },
            { value: 'lab', label: '实验/动手（浅橙）' },
          ],
        },
        { key: 'title', type: 'text', label: '标题' },
        { key: 'text', type: 'textarea', label: '内容', rows: 4 },
      ],
    },
    {
      type: 'columns',
      label: '分栏',
      glyph: '▥',
      category: '版式',
      hint: '两栏或三栏',
      create: function () {
        return {
          count: 2,
          columns: [
            { heading: '第一栏', text: '输入、条件或方法。' },
            { heading: '第二栏', text: '输出、结果或注意事项。' },
          ],
        };
      },
      fields: [
        {
          key: 'count',
          type: 'select',
          label: '栏数',
          options: [
            { value: 2, label: '两栏' },
            { value: 3, label: '三栏' },
          ],
          onChange: function (block, value) {
            var n = Number(value);
            var cols = block.columns || [];
            while (cols.length < n) cols.push({ heading: '第 ' + (cols.length + 1) + ' 栏', text: '' });
            block.columns = cols.slice(0, n);
          },
        },
        {
          key: 'columns',
          type: 'repeater',
          label: '各栏内容',
          itemFields: [
            { key: 'heading', type: 'text', label: '小标题' },
            { key: 'text', type: 'textarea', label: '正文', rows: 3 },
          ],
          addLabel: '添加一栏',
          factory: function () {
            return { heading: '新栏目', text: '' };
          },
        },
      ],
    },
    {
      type: 'card',
      label: '卡片',
      glyph: '▢',
      category: '版式',
      hint: '图标 + 标题 + 说明',
      create: function () {
        return {
          columns: 3,
          width: 'wide',
          caption: '',
          items: [
            { icon: 'detect', title: '检测', text: '找出目标在哪里。' },
            { icon: 'measure', title: '测量', text: '把像素换算成尺寸。' },
            { icon: 'reconstruct', title: '重建', text: '从照片恢复三维。' },
          ],
        };
      },
      fields: [
        {
          key: 'columns',
          type: 'select',
          label: '每行张数',
          options: [
            { value: 1, label: '1 张' },
            { value: 2, label: '2 张' },
            { value: 3, label: '3 张' },
            { value: 4, label: '4 张' },
          ],
        },
        {
          key: 'items',
          type: 'repeater',
          label: '卡片',
          itemFields: [
            { key: 'icon', type: 'select', label: '图标', options: ICON_OPTIONS },
            { key: 'title', type: 'text', label: '标题' },
            { key: 'text', type: 'textarea', label: '说明', rows: 2 },
          ],
          addLabel: '添加卡片',
          factory: function () {
            return { icon: 'target', title: '新卡片', text: '' };
          },
        },
        { key: 'caption', type: 'text', label: '图注' },
        { key: 'width', type: 'select', label: '宽度', options: IMAGE_WIDTHS },
      ],
    },
    {
      type: 'table',
      label: '表格',
      glyph: '▤',
      category: '版式',
      hint: '对比与数据',
      create: function () {
        return {
          headers: ['输入', '输出', '适用边界'],
          rows: [
            ['单张影像', '二维位置与尺寸', '需已知尺度或标定'],
            ['多视角影像', '三维点云与网格', '需足够重叠与纹理'],
          ],
          caption: '',
          width: 'wide',
        };
      },
      fields: [
        { key: 'headers', type: 'text', label: '表头', hint: '用逗号分隔，例如：输入,输出,边界' },
        { key: 'rows', type: 'grid', label: '表格行', hint: '一行一行填写，单元格用 | 分隔' },
        { key: 'caption', type: 'text', label: '表注' },
        { key: 'width', type: 'select', label: '宽度', options: IMAGE_WIDTHS },
      ],
    },
    {
      type: 'flow',
      label: '流程图',
      glyph: '→',
      category: '版式',
      hint: '按步骤排列',
      create: function () {
        return {
          direction: 'h',
          caption: '',
          steps: [
            { title: '采集', text: '多视角拍摄' },
            { title: '处理', text: '特征匹配与平差' },
            { title: '成果', text: '点云与模型' },
          ],
        };
      },
      fields: [
        {
          key: 'direction',
          type: 'select',
          label: '排列方向',
          options: [
            { value: 'h', label: '横向' },
            { value: 'v', label: '纵向' },
          ],
        },
        { key: 'steps', type: 'grid', label: '步骤', hint: '每行：标题 | 说明' },
        { key: 'caption', type: 'text', label: '图注' },
      ],
    },
    {
      type: 'placeholder',
      label: '待开发占位',
      glyph: '…',
      category: '专业',
      hint: '标注「交互实验待开发」',
      create: function () {
        return {
          badge: '交互实验待开发',
          title: 'MeasurementLab 靶标测量',
          text: '本实验正在开发，先以示意图和说明占位。',
          image: 'assets/img/target-board.svg',
          alt: '',
        };
      },
      fields: [
        { key: 'badge', type: 'text', label: '角标文字' },
        { key: 'title', type: 'text', label: '标题' },
        { key: 'text', type: 'textarea', label: '说明', rows: 2 },
        { key: 'image', type: 'image', label: '示意图（可留空）' },
        { key: 'alt', type: 'text', label: '替代文字' },
      ],
    },
  ];

  var blocksByType = {};
  blocks.forEach(function (b) {
    blocksByType[b.type] = b;
  });

  window.EVSData = {
    blocks: blocks,
    blockByType: function (type) {
      return blocksByType[type] || null;
    },
    components: components,
    componentsById: componentsById,
    componentList: function () {
      return components.slice();
    },
    assetList: function () {
      return (window.EVS_ASSETS || []).slice();
    },
    defaultParams: function (componentId) {
      var comp = componentsById[componentId];
      var params = {};
      if (!comp) return params;
      (comp.params || []).forEach(function (p) {
        params[p.key] = p.default;
      });
      return params;
    },
    makeBlock: function (type) {
      var def = blocksByType[type];
      if (!def) return null;
      var base = def.create ? def.create() : {};
      base.id = (window.EVSUtil && window.EVSUtil.uid('b')) || 'b-' + Math.random().toString(36).slice(2, 9);
      base.type = type;
      return base;
    },
    makeComponentBlock: function (componentId) {
      var comp = componentsById[componentId];
      var params = window.EVSData.defaultParams(componentId);
      return {
        id: 'b-' + Math.random().toString(36).slice(2, 9),
        type: 'component',
        componentId: componentId,
        instanceId: 'i-' + Math.random().toString(36).slice(2, 8),
        params: params,
        height: comp && comp.defaultSize ? comp.defaultSize.h : 620,
        caption: comp ? comp.zhName + '：拖动控件观察数值与图形如何一起变化。' : '',
      };
    },
    // 文本 ⇄ 数据结构的转换（供属性面板使用）
    conv: {
      linesToText: function (arr) {
        return (arr || []).join('\n');
      },
      textToLines: function (text) {
        return String(text || '')
          .split('\n')
          .map(function (s) {
            return s.trim();
          })
          .filter(Boolean);
      },
      headersToText: function (arr) {
        return (arr || []).join(', ');
      },
      textToHeaders: function (text) {
        return String(text || '')
          .split(/[,，]/)
          .map(function (s) {
            return s.trim();
          })
          .filter(Boolean);
      },
      rowsToText: function (rows) {
        return (rows || [])
          .map(function (r) {
            return (r || []).join(' | ');
          })
          .join('\n');
      },
      textToRows: function (text) {
        return String(text || '')
          .split('\n')
          .map(function (line) {
            return line.trim();
          })
          .filter(Boolean)
          .map(function (line) {
            return line.split('|').map(function (cell) {
              return cell.trim();
            });
          });
      },
    },
  };
})();
