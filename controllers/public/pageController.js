import {
  getAboutPageData,
  buildAboutFallbackPayload
} from '../../services/publicPageService.js';
import logger from '../../utils/logger.js';

function buildContext(res) {
  return {
    currentLang: res.locals?.currentLang,
    settings: res.locals?.settings,
    t: res.locals?.t
  };
}

export const pageController = {
  async about(req, res) {
    const context = buildContext(res);
    try {
      const viewData = await getAboutPageData(context);
      return res.render('public/about', viewData);
    } catch (err) {
      logger.error('Public pageController.about error:', { message: err.message, stack: err.stack });
      return res.status(500).render('public/about', buildAboutFallbackPayload(context));
    }
  }
};

export default pageController;
