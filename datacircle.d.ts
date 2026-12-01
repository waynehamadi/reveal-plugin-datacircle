/** The reveal.js plugin: Reveal.initialize({ plugins: [RevealDatacircle] }). */
declare function RevealDatacircle(): {
  id: 'datacircle';
  init(deck: unknown): void | Promise<void>;
};

export default RevealDatacircle;
export { RevealDatacircle };
