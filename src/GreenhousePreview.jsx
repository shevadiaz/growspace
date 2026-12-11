import { useEffect, useReducer, useRef } from 'react';

const palette = {
  lettuce: ['#76b74b', '#9bc96a', '#4f963d'],
  kangkung: ['#368c57', '#58ac68', '#2f7553'],
  pakcoy: ['#6bb54c', '#92cd64', '#448f44'],
  spinach: ['#4f9c57', '#74b879', '#32794d'],
};

export default function GreenhousePreview({ inputs, beds }) {
  const canvasRef = useRef(null);
  const camera = useRef({ angle: -0.66, elevation: 0.9, zoom: 1, drag: null });
  const [cameraVersion, redrawCamera] = useReducer((version) => version + 1, 0);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return undefined;
    let frame = 0;

    function draw() {
      const box = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(320, Math.round(box.width || 650));
      const height = Math.max(330, Math.round(box.height || 440));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sky = context.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#eef3fc');
      sky.addColorStop(1, '#f9fbff');
      context.fillStyle = sky;
      context.fillRect(0, 0, width, height);
      const gw = Number(inputs.ghWidth);
      const gl = Number(inputs.ghLength);
      context.fillStyle = '#5b6981';
      context.font = '600 12px system-ui';
      if (!(gw > 0 && gl > 0)) {
        context.textAlign = 'center';
        context.fillText('Enter greenhouse dimensions to see the 3D scene', width / 2, height / 2);
        return;
      }

      const { angle, elevation, zoom } = camera.current;
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);
      const se = Math.sin(elevation);
      const ce = Math.cos(elevation);
      const raw = (x, y, z) => ({
        x: ca * (x - gw / 2) - sa * (z - gl / 2),
        y: (sa * (x - gw / 2) + ca * (z - gl / 2)) * se - y * ce,
      });
      const corners = [[0, 0], [gw, 0], [gw, gl], [0, gl]].map(([x, z]) => raw(x, 0, z));
      const boundsX = corners.map((point) => point.x);
      const boundsY = corners.map((point) => point.y);
      const sceneW = Math.max(...boundsX) - Math.min(...boundsX);
      const sceneH = Math.max(...boundsY) - Math.min(...boundsY);
      const scale = Math.min((width - 85) / Math.max(0.1, sceneW), (height - 110) / Math.max(0.1, sceneH)) * zoom;
      const project = (x, y, z) => {
        const point = raw(x, y, z);
        return { x: width / 2 + point.x * scale, y: height * 0.54 + point.y * scale };
      };
      const polygon = (points, fill, stroke = null) => {
        context.beginPath();
        points.forEach((point, index) => {
          const at = project(...point);
          if (index === 0) context.moveTo(at.x, at.y);
          else context.lineTo(at.x, at.y);
        });
        context.closePath();
        context.fillStyle = fill;
        context.fill();
        if (stroke) {
          context.strokeStyle = stroke;
          context.lineWidth = 1;
          context.stroke();
        }
      };
      const line = (points, color, lineWidth = 1) => {
        context.beginPath();
        points.forEach((point, index) => {
          const at = project(...point);
          if (index === 0) context.moveTo(at.x, at.y);
          else context.lineTo(at.x, at.y);
        });
        context.strokeStyle = color;
        context.lineWidth = lineWidth;
        context.stroke();
      };
      polygon([[0, -0.06, 0], [gw, -0.06, 0], [gw, -0.06, gl], [0, -0.06, gl]], '#dde7df', '#adbdb6');
      const hydro = Math.max(0, Math.min(gw, Number(inputs.hydroWidth) || 0));
      const walk = Math.max(0, Math.min(gw - hydro, Number(inputs.walkwayWidth) || 0));
      if (hydro) polygon([[0, 0.002, 0], [hydro, 0.002, 0], [hydro, 0.002, gl], [0, 0.002, gl]], '#d3e9e4');
      if (walk) polygon([[hydro, 0.01, 0], [hydro + walk, 0.01, 0], [hydro + walk, 0.01, gl], [hydro, 0.01, gl]], '#f4dfcb');
      [[0, 0], [gw, 0], [0, gl], [gw, gl]].forEach(([x, z]) => line([[x, 0, z], [x, 2.1, z]], '#a7c0c6', 2));
      if (hydro > 0) {
        const rowCount = Math.min(8, Math.max(1, Math.floor(hydro / 0.45)));
        const channelWidth = Math.min(0.2, hydro / (rowCount + 1));
        const supportCount = Math.min(10, Math.max(2, Math.floor(gl / 2) + 1));
        for (let row = 0; row < rowCount; row += 1) {
          const centerX = hydro * (row + 1) / (rowCount + 1);
          const leftX = centerX - channelWidth / 2;
          const rightX = centerX + channelWidth / 2;
          for (let support = 0; support < supportCount; support += 1) {
            const z = gl * support / (supportCount - 1);
            line([[centerX, 0.03, z], [centerX, 0.62, z]], '#7898a4', 2);
          }
          polygon([[leftX, 0.62, 0], [rightX, 0.62, 0], [rightX, 0.62, gl], [leftX, 0.62, gl]], '#b6d9e3', '#648fa0');
          polygon([[rightX, 0.62, 0], [rightX, 0.62, gl], [rightX, 0.5, gl], [rightX, 0.5, 0]], '#7daabb', '#648fa0');
          const plantCount = Math.min(32, Math.max(2, Math.floor(gl / 0.65)));
          for (let plant = 0; plant < plantCount; plant += 1) {
            const z = gl * (plant + 0.5) / plantCount;
            const point = project(centerX, 0.78, z);
            context.fillStyle = palette[inputs.cropSelect]?.[plant % palette[inputs.cropSelect].length] || palette.lettuce[plant % palette.lettuce.length];
            context.beginPath();
            context.ellipse(point.x, point.y, 3.5, 2.5, 0, 0, Math.PI * 2);
            context.fill();
          }
        }
        context.fillStyle = '#52778b';
        context.font = '700 10px system-ui';
        context.textAlign = 'left';
        context.fillText('EXISTING HYDROPONICS', 16, 20);
      }
      const spacing = ({ lettuce: 0.25, kangkung: 0.2, pakcoy: 0.25, spinach: 0.2 })[inputs.cropSelect] || 0.25;
      const margin = Math.max(0, Number(inputs.edgeMargin) || 0);
      const objects = beds.map((bed, index) => ({
        depth: sa * (bed.x + bed.w / 2 - gw / 2) + ca * (bed.y + bed.l / 2 - gl / 2),
        draw: () => {
          const h = Math.max(0.1, Math.min(1.1, Number(inputs.bedDepth) || 0.3));
          const cornersAt = [[bed.x, bed.y], [bed.x + bed.w, bed.y], [bed.x + bed.w, bed.y + bed.l], [bed.x, bed.y + bed.l]];
          polygon(cornersAt.map(([x, z]) => [x, 0, z]), '#a8a5a2');
          polygon([[bed.x, 0, bed.y], [bed.x, 0, bed.y + bed.l], [bed.x, h, bed.y + bed.l], [bed.x, h, bed.y]], '#b48d68', '#846c55');
          polygon([[bed.x, h, bed.y], [bed.x + bed.w, h, bed.y], [bed.x + bed.w, h, bed.y + bed.l], [bed.x, h, bed.y + bed.l]], '#775339', '#d3b48a');
          const nx = Math.min(16, Math.floor(Math.max(0, bed.w - margin * 2) / spacing));
          const nz = Math.min(40, Math.floor(Math.max(0, bed.l - margin * 2) / spacing));
          const colors = palette[inputs.cropSelect] || palette.lettuce;
          for (let z = 0; z < nz; z += 1) {
            for (let x = 0; x < nx; x += 1) {
              const px = bed.x + margin + (x + 0.5) * spacing;
              let pz = bed.y + margin + (z + 0.5) * spacing;
              const plantX = inputs.cropSelect === 'pakcoy' || inputs.cropSelect === 'spinach'
                ? px + (z % 2) * spacing * 0.32 : px;
              const point = project(plantX, h + 0.16, pz);
              const radius = Math.max(2, Math.min(7, spacing * scale * 0.35));
              context.fillStyle = colors[(x + z) % colors.length];
              context.beginPath();
              context.ellipse(point.x, point.y, radius, radius * 0.65, 0, 0, Math.PI * 2);
              context.fill();
            }
          }
          const label = project(bed.x + bed.w / 2, h + 0.15, bed.y + bed.l / 2);
          context.fillStyle = '#263a50';
          context.font = '700 12px system-ui';
          context.textAlign = 'center';
          context.fillText(`B${index + 1}`, label.x, label.y);
        },
      }));
      objects.sort((a, b) => a.depth - b.depth).forEach((item) => item.draw());
      context.font = '600 11px system-ui';
      context.textAlign = 'left';
      context.fillStyle = '#62768a';
      context.fillText(`${gw} m wide × ${gl} m long · ${beds.length} raised bed(s)`, 16, height - 17);
    }

    function resize() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    draw();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [inputs, beds, cameraVersion]);

  function onPointerDown(event) {
    camera.current.drag = {
      x: event.clientX,
      y: event.clientY,
      angle: camera.current.angle,
      elevation: camera.current.elevation,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event) {
    const drag = camera.current.drag;
    if (!drag) return;
    camera.current.angle = drag.angle + (event.clientX - drag.x) * 0.009;
    camera.current.elevation = Math.max(0.25, Math.min(1.4, drag.elevation + (event.clientY - drag.y) * 0.006));
    redrawCamera();
  }

  function resetCamera() {
    camera.current = { angle: -0.66, elevation: 0.9, zoom: 1, drag: null };
    redrawCamera();
  }

  function onWheel(event) {
    event.preventDefault();
    camera.current.zoom = Math.max(0.65, Math.min(3.5, camera.current.zoom * Math.exp(-event.deltaY * 0.0015)));
    redrawCamera();
  }

  return (
    <>
      <div className="preview3d-wrap">
        <canvas ref={canvasRef} aria-label="Interactive isometric greenhouse and crop planting visualization" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={() => { camera.current.drag = null; }} onPointerCancel={() => { camera.current.drag = null; }} onWheel={onWheel} />
        <div className="preview3d-controls"><span><i className="bi bi-arrows-move" /> Drag to rotate · Scroll to zoom</span><button type="button" onClick={resetCamera}><i className="bi bi-arrow-repeat" /> Reset camera</button></div>
        <p className="preview-crop-note">{inputs.cropSelect === 'kangkung' ? 'Kangkung: upright narrow leaves shown in continuous planting rows (20 cm spacing).' : `${inputs.cropSelect}: illustrative crop pattern using ${spacingNote(inputs.cropSelect)} spacing.`}</p>
        <p className="preview-disclaimer">Illustrative 3D preview. Plant shapes, growth stages and spacing are schematic, not agronomic or construction specifications.</p>
      </div>
    </>
  );
}

function spacingNote(crop) {
  return crop === 'spinach' || crop === 'kangkung' ? '20 cm' : '25 cm';
}

