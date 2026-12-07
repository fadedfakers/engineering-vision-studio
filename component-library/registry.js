/* 自动生成：由 tools/build-data.mjs 从 component-library/registry.json 生成，请勿手工修改。 */
(function (global) {
  global.EVS_REGISTRY = {
  "schemaVersion": "0.3",
  "updated": "2026-03-18",
  "components": [
    {
      "id": "camera-model",
      "name": "CameraModel",
      "zhName": "针孔相机成像",
      "purpose": "拖动空间目标点、调节焦距与物距，观察小孔成像如何在像平面和像素阵列上落点，理解 f·X/Z 的来源。",
      "version": "0.1.0",
      "category": "成像几何",
      "entry": "component-library/camera-model/index.html",
      "files": [
        "shared/theme.css",
        "shared/theme.js",
        "camera-model/index.html",
        "camera-model/lab.css",
        "camera-model/app.js"
      ],
      "defaultSize": {
        "w": 1000,
        "h": 660
      },
      "minHeight": 600,
      "params": [
        {
          "key": "focal",
          "label": "焦距 f（mm）",
          "type": "range",
          "default": 35,
          "min": 8,
          "max": 120,
          "step": 1
        },
        {
          "key": "pixelPitch",
          "label": "像元尺寸（μm）",
          "type": "range",
          "default": 3.45,
          "min": 1.4,
          "max": 9,
          "step": 0.05
        },
        {
          "key": "distance",
          "label": "物距 Z（mm）",
          "type": "range",
          "default": 4000,
          "min": 500,
          "max": 20000,
          "step": 100
        },
        {
          "key": "objectHeight",
          "label": "目标高度（mm）",
          "type": "range",
          "default": 1200,
          "min": 100,
          "max": 4000,
          "step": 50
        },
        {
          "key": "showRays",
          "label": "显示光线",
          "type": "boolean",
          "default": true
        }
      ],
      "responsive": {
        "breakpoint": 720,
        "rule": "宽度 ≥720px：左侧参数控制列（约 290px）+ 右侧光路图与像素视图；<720px：上下堆叠，控件单列，图区等比缩放。",
        "minWidth": 320,
        "fluidHeight": true
      },
      "dependencies": {
        "shared": [
          "shared/theme.css",
          "shared/theme.js"
        ],
        "assets": [],
        "external": [],
        "note": "零依赖，无网络请求；所有图形由内联 SVG 生成。"
      }
    },
    {
      "id": "image-pixel-lab",
      "name": "ImagePixelLab",
      "zhName": "图像像素实验",
      "purpose": "在一张工程影像上查看像素坐标、RGB 值与局部放大，理解「图像由像素组成」以及分辨率、细节与噪声的关系。",
      "version": "0.1.0",
      "category": "图像基础",
      "entry": "component-library/image-pixel-lab/index.html",
      "files": [
        "shared/theme.css",
        "shared/theme.js",
        "shared/images.js",
        "image-pixel-lab/index.html",
        "image-pixel-lab/lab.css",
        "image-pixel-lab/app.js"
      ],
      "defaultSize": {
        "w": 980,
        "h": 660
      },
      "minHeight": 560,
      "params": [
        {
          "key": "image",
          "label": "示例影像",
          "type": "select",
          "default": "steel-frame",
          "options": [
            {
              "value": "steel-frame",
              "label": "钢桁架工程现场"
            },
            {
              "value": "crack",
              "label": "混凝土裂缝近景"
            },
            {
              "value": "target",
              "label": "标定靶标与标尺"
            }
          ]
        },
        {
          "key": "zoom",
          "label": "放大倍数",
          "type": "range",
          "default": 8,
          "min": 2,
          "max": 16,
          "step": 1
        },
        {
          "key": "showGrid",
          "label": "显示像素网格",
          "type": "boolean",
          "default": true
        },
        {
          "key": "showValues",
          "label": "显示像素数值",
          "type": "boolean",
          "default": true
        }
      ],
      "responsive": {
        "breakpoint": 720,
        "rule": "宽度 ≥720px：影像 + 读数 + 放大镜/直方图三列；<720px：影像在上，读数与放大镜上下堆叠，放大镜尺寸自适应。",
        "minWidth": 320,
        "fluidHeight": true
      },
      "dependencies": {
        "shared": [
          "shared/theme.css",
          "shared/theme.js",
          "shared/images.js"
        ],
        "assets": [
          "assets/img/hero-site.png",
          "assets/img/crack-closeup.png",
          "assets/img/target-board.png"
        ],
        "external": [],
        "note": "示例影像以 data URI 内嵌（shared/images.js），避免 file:// 下 canvas 像素被跨域污染。"
      }
    }
  ]
};
})(typeof window !== 'undefined' ? window : globalThis);
