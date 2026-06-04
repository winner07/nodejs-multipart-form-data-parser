import { createServer } from 'node:http';
import { multiParser, type ParsedBody, type ParsedFile } from 'multi-parser';

const PORT = 3000;

const server = createServer((req, res) => {
  if (req.url === '/upload' && req.method === 'POST') {
    const parser = multiParser(req, {
      uploadDir: 'my-files/',
    });

    parser.on('file', (file: ParsedFile) => {
      console.log('file: ');
      console.dir(file, { depth: 2 });
    });

    parser.on('finish', (result: ParsedBody) => {
      res.end();
      console.log('Parsed body: ');
      console.dir(result, { depth: 4 });
    });

    parser.on('error', (err) => {
      console.error(err);
      res.end();
    });
  }
});

server.listen(PORT, () => {
  console.log(`Server running on ${PORT}`);
});
