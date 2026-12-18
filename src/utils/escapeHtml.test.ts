import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, isSafeQrImageUrl } from './escapeHtml';

test('escapeHtml neutralizes HTML special characters and quotes', () => {
  assert.equal(
    escapeHtml(`<script>alert("x&'y")</script>`),
    '&lt;script&gt;alert(&quot;x&amp;&#39;y&quot;)&lt;/script&gt;'
  );
  assert.equal(escapeHtml(null), '');
});

test('isSafeQrImageUrl accepts https and raster base64 data URIs only', () => {
  assert.equal(isSafeQrImageUrl('https://api.qrserver.com/v1/create-qr-code/?data=test'), true);
  assert.equal(isSafeQrImageUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeQrImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeQrImageUrl('data:text/html;base64,PHNjcmlwdD4='), false);
  assert.equal(isSafeQrImageUrl('http://insecure.example/qr.png'), false);
});
