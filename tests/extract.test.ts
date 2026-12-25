// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { extractPageText } from '../src/content/extract';

afterEach(() => {
  document.body.replaceChildren();
  document.body.removeAttribute('contenteditable');
});

describe('extractPageText', () => {
  it('keeps inline words intact and adds boundaries between blocks and line breaks', () => {
    document.body.innerHTML =
      '<h1>First</h1><p><strong>book</strong>mark<br> new   line</p><p>Last</p>';
    expect(extractPageText()).toBe('First bookmark new line Last');
  });

  it('does not read control values, initial values, custom editors or editable descendants', () => {
    document.body.innerHTML = `
      Read me
      <input type="text" value="account"><input type="password" value="pass">
      <textarea>draft</textarea><select><option>secret</option></select>
      <div contenteditable="plaintext-only"><p>message</p></div>
      <div contenteditable><span contenteditable="false">private</span></div>
      <div role="textbox">note</div><div role="searchbox">recent query</div>
      <div role="combobox">choice</div><output>value</output>
    `;
    const before = document.body.innerHTML;
    expect(extractPageText()).toBe('Read me');
    expect(document.body.innerHTML).toBe(before);
  });

  it('excludes whole-page editors', () => {
    document.body.textContent = 'unpublished text';
    document.body.setAttribute('contenteditable', 'true');
    expect(extractPageText()).toBe('');
  });

  it('skips hidden ancestors, embedded content and non-rendered markup', () => {
    document.body.innerHTML = `
      <style>.hide { display: none; }</style>
      <script>never</script><template>secret</template><noscript>hidden</noscript>
      <div hidden>private</div><div aria-hidden="true">hidden</div>
      <div class="hide"><p>nested</p></div>
      <section style="visibility:hidden">secret</section>
      <span style="opacity:0">invisible</span><iframe>embedded</iframe>
      <p>Visible paragraph</p>
    `;
    expect(extractPageText()).toBe('Visible paragraph');
  });

  it('only reads the summary of a collapsed disclosure', () => {
    document.body.innerHTML = '<details><summary>Summary</summary>private<p>hidden</p></details>';
    expect(extractPageText()).toBe('Summary');
  });
});
