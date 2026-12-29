JARVIS v0.3 Local AI — iPhone PWA

รุ่นนี้เพิ่มการรันโมเดล AI จริงภายในเบราว์เซอร์ด้วย WebLLM + WebGPU
ไม่มีการส่ง prompt ไปยัง AI inference API ของบริษัทอื่น

โมเดลที่มีในตัวเลือก:
- Qwen3.5-2B-q4f16_1-MLC (ค่าเริ่มต้น; estimated VRAM 2.2 GB)
- Qwen3.5-0.8B-q4f16_1-MLC (รุ่นเล็กสำหรับทดสอบ)
- Qwen3.5-4B-q4f16_1-MLC (ทดลอง; estimated VRAM 3.8 GB)

ข้อกำหนด:
- Safari/iOS ที่มี WebGPU (Safari 26 / iOS 26 ขึ้นไปตามข้อมูล WebKit)
- เปิดผ่าน HTTPS
- ต้องใช้อินเทอร์เน็ตครั้งแรกเพื่อโหลด runtime และโมเดล
- โมเดลถูกเก็บใน browser cache; การคงอยู่ของ cache ขึ้นกับระบบจัดเก็บและพื้นที่ว่างของ Safari
- การทำงานหนักอาจทำให้ Safari ปิดแท็บเมื่อหน่วยความจำไม่พอ
- เริ่มจาก 2B ก่อน; ทดลอง 4B เมื่อมีพื้นที่ว่างและยอมรับความเสี่ยงที่โหลดไม่สำเร็จ

ติดตั้งจาก iPhone:
1. แตกไฟล์ ZIP ในแอป Files
2. สร้าง GitHub repository ใหม่แบบ Public ชื่อ jarvis-local-ai
3. อัปโหลดไฟล์ทั้งหมดในโฟลเดอร์นี้ไปที่ root ของ repository
4. Settings > Pages > Deploy from a branch > main > /(root)
5. รอให้ GitHub Pages เผยแพร่เว็บไซต์
6. เปิด URL ผ่าน Safari > Share > Add to Home Screen
7. เปิด JARVIS > สมอง AI > เลือก Qwen3.5 2B > โหลดโมเดล
8. รอจน progress สำเร็จ แล้วกลับหน้า สนทนา

หมายเหตุด้านความสามารถ:
- นี่เป็น PWA ที่รันโมเดลภาษาในเบราว์เซอร์จริง ไม่ใช่แอป native ที่ลงจาก App Store
- Core Brain Skills และ General Skills จะถูกนำไปประกอบเป็น system prompt เท่านั้น
- Skills ยังไม่สามารถรันโค้ดภายนอกหรือควบคุมอุปกรณ์
- Memory ใช้ localStorage ของเบราว์เซอร์ และมีปุ่มส่งออก JSON
- ยังไม่มี image/video/3D generation, voice, web search, autonomous background agents หรือ native iOS permissions
- Qwen3.5 4B มีให้เลือก แต่ต้องทดสอบจริงบนเครื่อง; รุ่น 2B เป็นค่าเริ่มต้นที่ระมัดระวังกว่า
- WebLLM runtime โหลดจาก esm.run CDN; โมเดลโหลดจากแหล่งโมเดลที่ WebLLM กำหนดไว้
- ไม่ใส่ secret/API key ในไฟล์ frontend
