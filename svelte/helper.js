function startPing() {
  function ping() {
    const id = new URLSearchParams(location.search).get('id');
    post('/ping', {id}, (res) => {
      if (res == "error") {
        location.replace('/')
      }
    })
  }
  ping()
  setInterval(ping, 5000)
}

function post(path, data, callback) {
  let body = data;
  let headers = {};
  let isFormData = data instanceof FormData;

  if (isFormData) {
    body = data;
  } else if (data !== null && typeof data === 'object') {
    body = JSON.stringify(data);
    headers['Content-Type'] = 'application/json';
  } else if (typeof data === 'string') {
    try {
      JSON.parse(data);
      headers['Content-Type'] = 'application/json';
    } catch (e) {
      headers['Content-Type'] = 'text/plain';
    }
  }

  fetch(path, {
    method: 'POST',
    headers: headers, // Pass dynamic headers object
    body: body,
  })
    .then((response) => {
      const resContentType = response.headers.get('content-type');
      const isJson = resContentType && resContentType.includes('application/json');

      return response.text().then((text) => {
        let responseData;
        try {
          responseData = isJson && text ? JSON.parse(text) : text;
        } catch (e) {
          return;
        }
        if (typeof callback === 'function') {
          callback(responseData);
        }
      });
    })
    .catch((error) => {
      console.log(error)
    });
}

export { post, startPing }
