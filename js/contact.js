/* 문의 양식: Formspree로 보내고 결과를 페이지 안에서 알려 준다 */
(function () {
  var form = document.getElementById('contact-form');
  if (!form) return;

  var statusEl = form.querySelector('.form-status');
  var button = form.querySelector('button[type="submit"]');
  var subject = form.querySelector('input[name="_subject"]');
  var FALLBACK = '잠시 후 다시 시도하시거나 donghee35@gmail.com으로 직접 보내 주세요.';

  function setStatus(text, kind) {
    statusEl.textContent = text;
    statusEl.className = 'form-status' + (kind ? ' ' + kind : '');
  }

  function check() {
    var firstBad = null;
    form.querySelectorAll('[required]').forEach(function (el) {
      var ok = el.type === 'checkbox' ? el.checked : el.value.trim() !== '' && el.checkValidity();
      el.classList.toggle('invalid', !ok);
      if (!ok && !firstBad) firstBad = el;
    });
    return firstBad;
  }

  form.addEventListener('input', function (e) {
    if (e.target.classList.contains('invalid')) e.target.classList.remove('invalid');
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();

    if (form.action.indexOf('YOUR_FORM_ID') !== -1) {
      setStatus('문의 양식을 준비하고 있습니다. ' + FALLBACK.replace('잠시 후 다시 시도하시거나 ', ''), 'error');
      return;
    }

    var bad = check();
    if (bad) {
      setStatus(bad.type === 'email' && bad.value.trim()
        ? '이메일 주소를 다시 확인해 주세요.'
        : (bad.type === 'checkbox' ? '개인정보 수집에 동의해 주세요.' : '필수 항목을 모두 채워 주세요.'), 'error');
      bad.focus();
      return;
    }

    var category = form.querySelector('[name="category"]').value;
    var title = form.querySelector('[name="title"]').value.trim();
    subject.value = '[이성과 본질] ' + category + ' - ' + title;

    button.disabled = true;
    setStatus('보내는 중입니다…');

    fetch(form.action, {
      method: 'POST',
      body: new FormData(form),
      headers: { Accept: 'application/json' }
    }).then(function (res) {
      if (res.ok) {
        form.reset();
        setStatus('문의가 접수되었습니다. 확인 후 이메일로 답변드리겠습니다.', 'ok');
      } else {
        setStatus('보내지 못했습니다. ' + FALLBACK, 'error');
      }
    }).catch(function () {
      setStatus('네트워크 문제로 보내지 못했습니다. ' + FALLBACK, 'error');
    }).then(function () {
      button.disabled = false;
    });
  });
})();
