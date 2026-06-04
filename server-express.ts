import express, { type Request, type Response } from 'express';
import {
  multiParser,
  RequestError,
  type ParsedBody,
  multiParserMiddleware,
} from './src/index.ts';

const app = express();
const PORT = 3000;

app.use(express.static('public'));

/*app.use(
  multiParserMiddleware({
    uploadDir: 'my-files/',
    //allowFileTypes: ['text/plain'],
  }),
);*/

app.post('/upload', (req, res) => {
  /*console.log('Parsed body: ');
  console.dir(
    {
      fields: req.fields,
      files: req.files,
    },
    { depth: 4 },
  );
  res.end('OK');
*/
  const parser = multiParser(req, {
    uploadDir: 'my-files/',
    maxFileSize: 9999 * 1024 * 1024,
    //saveFiles: false,
    //maxFiles: 2,
    //allowFileTypes: ['text/plain'],
  });

  parser.on('file', (file) => {
    console.log('file: ');
    console.dir(file, { depth: 4 });
  });

  parser.on('finish', (result: ParsedBody) => {
    res.json(result);
    console.log('Parsed body: ');
    console.dir(result, { depth: 4 });
  });

  parser.on('error', (err) => {
    console.error(err);
    if (err instanceof RequestError) {
      res.end();
    }
  });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
